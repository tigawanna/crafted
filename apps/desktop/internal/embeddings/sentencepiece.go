package embeddings

import (
	"container/heap"
	"encoding/binary"
	"errors"
	"fmt"
	"math"
	"strings"
)

// sentencePieceSpace is the meta symbol SentencePiece uses for a space when
// whitespace escaping is on (the default, and what EmbeddingGemma's model
// expects).
const sentencePieceSpace = "\u2581" // ▁

var errMalformedProtobuf = errors.New("embeddings: malformed protobuf")

// sentencePieceType is SentencePiece's SentencePiece.Type enum.
type sentencePieceType uint8

const (
	sentencePieceNormal      sentencePieceType = 1
	sentencePieceUnknown     sentencePieceType = 2
	sentencePieceControl     sentencePieceType = 3
	sentencePieceUserDefined sentencePieceType = 4
	sentencePieceUnused      sentencePieceType = 5
	sentencePieceByte        sentencePieceType = 6
)

// sentencePiece is one vocabulary entry.
type sentencePiece struct {
	text  string
	score float32
	kind  sentencePieceType
}

// SentencePieceTokenizer is a pure-Go BPE encoder for the SentencePiece model
// inside EmbeddingGemma's .litertlm bundle. It covers the configuration that
// model uses: identity normalization, escaped whitespace, no dummy prefix and
// byte fallback. ParseSentencePieceModel rejects anything else rather than
// silently producing different tokens.
type SentencePieceTokenizer struct {
	pieces          []sentencePiece
	idByPiece       map[string]int32
	scoreByPiece    map[string]float32
	bytePieces      [256]string
	hasByteFallback bool
	unkPiece        string
	bosID           int32
	eosID           int32
}

// ParseSentencePieceModel decodes a SentencePiece .model protobuf.
func ParseSentencePieceModel(data []byte) (*SentencePieceTokenizer, error) {
	var (
		pieces          []sentencePiece
		modelType       = uint64(1) // TrainerSpec.model_type defaults to UNIGRAM
		byteFallback    = false
		normalizerName  = ""
		normalizerChars []byte
		addDummyPrefix  = true
		removeExtraWS   = true
		escapeWS        = true
	)
	err := protoFields(data, func(field protoField) error {
		switch field.number {
		case 1: // repeated SentencePiece pieces
			piece, err := parseSentencePiece(field.bytes)
			if err != nil {
				return err
			}
			pieces = append(pieces, piece)
		case 2: // TrainerSpec
			return protoFields(field.bytes, func(spec protoField) error {
				switch spec.number {
				case 3: // model_type
					modelType = spec.varint
				case 35: // byte_fallback
					byteFallback = spec.varint != 0
				}
				return nil
			})
		case 3: // NormalizerSpec
			return protoFields(field.bytes, func(spec protoField) error {
				switch spec.number {
				case 1:
					normalizerName = string(spec.bytes)
				case 2:
					normalizerChars = spec.bytes
				case 3:
					addDummyPrefix = spec.varint != 0
				case 4:
					removeExtraWS = spec.varint != 0
				case 5:
					escapeWS = spec.varint != 0
				}
				return nil
			})
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	if len(pieces) == 0 {
		return nil, fmt.Errorf("%w: SentencePiece model has no pieces", errMalformedProtobuf)
	}
	const bpeModelType = 2
	if modelType != bpeModelType {
		return nil, fmt.Errorf("embeddings: SentencePiece model type %d is not BPE", modelType)
	}
	if normalizerName != "identity" || len(normalizerChars) != 0 || addDummyPrefix || removeExtraWS || !escapeWS {
		return nil, fmt.Errorf(
			"embeddings: unsupported SentencePiece normalizer %q (dummy prefix=%t, remove extra whitespace=%t, escape whitespace=%t)",
			normalizerName, addDummyPrefix, removeExtraWS, escapeWS,
		)
	}

	tokenizer := &SentencePieceTokenizer{
		pieces:       pieces,
		idByPiece:    make(map[string]int32, len(pieces)),
		scoreByPiece: make(map[string]float32, len(pieces)),
		bosID:        -1,
		eosID:        -1,
	}
	for id, piece := range pieces {
		tokenizer.idByPiece[piece.text] = int32(id)
		tokenizer.scoreByPiece[piece.text] = piece.score
		switch {
		case piece.kind == sentencePieceByte:
			// Byte pieces are named "<0x7F>" and cover every UTF-8 byte.
			var value byte
			if _, err := fmt.Sscanf(piece.text, "<0x%02X>", &value); err == nil {
				tokenizer.bytePieces[value] = piece.text
			}
		case piece.kind == sentencePieceUnknown:
			tokenizer.unkPiece = piece.text
		case piece.kind == sentencePieceControl && piece.text == "<bos>":
			tokenizer.bosID = int32(id)
		case piece.kind == sentencePieceControl && piece.text == "<eos>":
			tokenizer.eosID = int32(id)
		}
	}
	tokenizer.hasByteFallback = byteFallback && tokenizer.bytePieces[0] != ""
	return tokenizer, nil
}

// parseSentencePiece decodes one SentencePiece message: piece (1), score (2),
// type (3).
func parseSentencePiece(data []byte) (sentencePiece, error) {
	piece := sentencePiece{kind: sentencePieceNormal}
	err := protoFields(data, func(field protoField) error {
		switch field.number {
		case 1:
			piece.text = string(field.bytes)
		case 2:
			if field.wire != protoWireFixed32 {
				return fmt.Errorf("%w: SentencePiece score has wire type %d", errMalformedProtobuf, field.wire)
			}
			piece.score = math.Float32frombits(field.fixed32)
		case 3:
			piece.kind = sentencePieceType(field.varint)
		}
		return nil
	})
	return piece, err
}

// Encode tokenizes text without special tokens.
func (t *SentencePieceTokenizer) Encode(text string) []int32 {
	escaped := strings.ReplaceAll(text, " ", sentencePieceSpace)
	symbols := t.merge(t.initialSymbols(escaped))
	ids := make([]int32, len(symbols))
	for i, symbol := range symbols {
		ids[i] = t.idByPiece[symbol]
	}
	return ids
}

// EncodeDocument tokenizes text the way EmbeddingGemma expects a document:
// BOS at the start, EOS at the end. Missing special pieces are simply skipped.
func (t *SentencePieceTokenizer) EncodeDocument(text string) []int32 {
	ids := t.Encode(text)
	document := make([]int32, 0, len(ids)+2)
	if t.bosID >= 0 {
		document = append(document, t.bosID)
	}
	document = append(document, ids...)
	if t.eosID >= 0 {
		document = append(document, t.eosID)
	}
	return document
}

// initialSymbols splits text into the starting symbols of BPE: one per rune
// that exists in the vocabulary, otherwise one per UTF-8 byte (byte fallback)
// or a single unknown symbol.
func (t *SentencePieceTokenizer) initialSymbols(text string) []string {
	symbols := make([]string, 0, len(text))
	for _, r := range text {
		piece := string(r)
		if _, ok := t.idByPiece[piece]; ok {
			symbols = append(symbols, piece)
			continue
		}
		if t.hasByteFallback {
			for _, b := range []byte(piece) {
				symbols = append(symbols, t.bytePieces[b])
			}
			continue
		}
		symbols = append(symbols, t.unkPiece)
	}
	return symbols
}

// sentencePieceNode is one symbol in the merge list. Indices act as links, so
// merging is O(1) after the queue pop; alive marks nodes that were merged away.
type sentencePieceNode struct {
	piece   string
	prev    int
	next    int
	alive   bool
	version uint32
}

// sentencePieceCandidate is a queued adjacent pair. version invalidates it
// when either side changed since it was pushed (a lazy priority queue).
type sentencePieceCandidate struct {
	score   float32
	left    int
	version uint32
}

// sentencePieceMergeQueue is a max-heap by score, ties broken by leftmost
// position like SentencePiece's own agenda. container/heap works on any type
// with Len, Less, Swap, Push and Pop: these five methods make the slice type
// satisfy heap.Interface implicitly, with no "implements" anywhere. Push and
// Pop take a pointer receiver because they change the slice's length.
type sentencePieceMergeQueue []sentencePieceCandidate

func (q sentencePieceMergeQueue) Len() int { return len(q) }
func (q sentencePieceMergeQueue) Less(i, j int) bool {
	if q[i].score != q[j].score {
		return q[i].score > q[j].score
	}
	return q[i].left < q[j].left
}
func (q sentencePieceMergeQueue) Swap(i, j int) { q[i], q[j] = q[j], q[i] }
func (q *sentencePieceMergeQueue) Push(x any) {
	*q = append(*q, x.(sentencePieceCandidate))
}
func (q *sentencePieceMergeQueue) Pop() any {
	old := *q
	last := len(old) - 1
	item := old[last]
	*q = old[:last]
	return item
}

// merge repeatedly joins the adjacent pair whose combined piece has the
// highest vocabulary score, the classic BPE loop.
func (t *SentencePieceTokenizer) merge(symbols []string) []string {
	if len(symbols) < 2 {
		return symbols
	}
	nodes := make([]sentencePieceNode, len(symbols))
	for i, symbol := range symbols {
		nodes[i] = sentencePieceNode{piece: symbol, prev: i - 1, next: i + 1, alive: true}
	}
	nodes[len(nodes)-1].next = -1

	queue := make(sentencePieceMergeQueue, 0, len(symbols))
	push := func(left int) {
		if left < 0 || !nodes[left].alive {
			return
		}
		right := nodes[left].next
		if right < 0 {
			return
		}
		score, ok := t.scoreByPiece[nodes[left].piece+nodes[right].piece]
		if !ok {
			return
		}
		queue = append(queue, sentencePieceCandidate{score: score, left: left, version: nodes[left].version})
	}
	for i := 0; i < len(nodes)-1; i++ {
		push(i)
	}
	heap.Init(&queue)

	for queue.Len() > 0 {
		// heap.Pop returns `any`; .(sentencePieceCandidate) is a type
		// assertion back to the concrete type (it panics if it is wrong,
		// which here would be a bug, since only candidates are pushed).
		candidate := heap.Pop(&queue).(sentencePieceCandidate)
		left := &nodes[candidate.left]
		if !left.alive || left.version != candidate.version {
			continue
		}
		rightIndex := left.next
		if rightIndex < 0 {
			continue
		}
		right := &nodes[rightIndex]
		merged := left.piece + right.piece
		if score, ok := t.scoreByPiece[merged]; !ok || score != candidate.score {
			continue
		}
		left.piece = merged
		left.version++
		left.next = right.next
		right.alive = false
		if left.next >= 0 {
			nodes[left.next].prev = candidate.left
		}
		push(left.prev)
		push(candidate.left)
	}

	merged := make([]string, 0, len(nodes))
	for i := 0; i >= 0 && i < len(nodes); i = nodes[i].next {
		if nodes[i].alive {
			merged = append(merged, nodes[i].piece)
		}
	}
	return merged
}

// protoWireType values of the protobuf encoding.
const (
	protoWireVarint  = 0
	protoWireFixed64 = 1
	protoWireBytes   = 2
	protoWireFixed32 = 5
)

// protoField is one decoded protobuf field: only the member matching its wire
// type is set.
type protoField struct {
	number  int
	wire    int
	varint  uint64
	bytes   []byte
	fixed32 uint32
}

// protoFields walks a protobuf message. The wire format is a sequence of
// (field number, wire type) keys followed by payloads; fields we do not care
// about are skipped by length, which is what lets this read a 262k-piece model
// without generated code.
func protoFields(data []byte, visit func(protoField) error) error {
	for pos := 0; pos < len(data); {
		// Uvarint decodes a protobuf varint: 7 bits per byte, low bits first.
		// n is how many bytes it used (<= 0 means the data was bad).
		key, n := binary.Uvarint(data[pos:])
		if n <= 0 {
			return fmt.Errorf("%w: bad field key at %d", errMalformedProtobuf, pos)
		}
		pos += n
		field := protoField{number: int(key >> 3), wire: int(key & 7)}
		switch field.wire {
		case protoWireVarint:
			value, n := binary.Uvarint(data[pos:])
			if n <= 0 {
				return fmt.Errorf("%w: bad varint at %d", errMalformedProtobuf, pos)
			}
			pos += n
			field.varint = value
		case protoWireFixed64:
			if pos+8 > len(data) {
				return fmt.Errorf("%w: fixed64 at %d runs past the end", errMalformedProtobuf, pos)
			}
			pos += 8
		case protoWireBytes:
			length, n := binary.Uvarint(data[pos:])
			if n <= 0 || length > uint64(len(data)-pos-n) {
				return fmt.Errorf("%w: length-delimited field at %d runs past the end", errMalformedProtobuf, pos)
			}
			pos += n
			field.bytes = data[pos : pos+int(length)]
			pos += int(length)
		case protoWireFixed32:
			if pos+4 > len(data) {
				return fmt.Errorf("%w: fixed32 at %d runs past the end", errMalformedProtobuf, pos)
			}
			field.fixed32 = binary.LittleEndian.Uint32(data[pos:])
			pos += 4
		default:
			return fmt.Errorf("%w: unsupported wire type %d", errMalformedProtobuf, field.wire)
		}
		if err := visit(field); err != nil {
			return err
		}
	}
	return nil
}
