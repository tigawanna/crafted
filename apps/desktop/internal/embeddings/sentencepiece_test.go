package embeddings

import (
	"encoding/binary"
	"math"
	"testing"
)

// appendProtoVarint encodes a protobuf varint field.
func appendProtoVarint(dst []byte, number int, value uint64) []byte {
	var buf [binary.MaxVarintLen64]byte
	n := binary.PutUvarint(buf[:], uint64(number)<<3)
	n += binary.PutUvarint(buf[n:], value)
	return append(dst, buf[:n]...)
}

// appendProtoBytes encodes a protobuf length-delimited field.
func appendProtoBytes(dst []byte, number int, value []byte) []byte {
	var buf [binary.MaxVarintLen64]byte
	n := binary.PutUvarint(buf[:], uint64(number)<<3|2)
	n += binary.PutUvarint(buf[n:], uint64(len(value)))
	dst = append(dst, buf[:n]...)
	return append(dst, value...)
}

// appendProtoFloat32 encodes a protobuf fixed32 field (SentencePiece scores).
func appendProtoFloat32(dst []byte, number int, value float32) []byte {
	var buf [binary.MaxVarintLen64]byte
	n := binary.PutUvarint(buf[:], uint64(number)<<3|5)
	dst = append(dst, buf[:n]...)
	return binary.LittleEndian.AppendUint32(dst, math.Float32bits(value))
}

// testSentencePieceModel builds a tiny valid SentencePiece BPE model: the
// pieces given, plus a BPE trainer spec and the identity normalizer the
// tokenizer supports. Scores are the piece length, so BPE prefers the longest
// merge available - enough to exercise the merge queue.
func testSentencePieceModel(t *testing.T, pieces []sentencePiece) []byte {
	t.Helper()
	var model []byte
	for _, piece := range pieces {
		var message []byte
		message = appendProtoBytes(message, 1, []byte(piece.text))
		score := piece.score
		if score == 0 {
			score = float32(len(piece.text))
		}
		message = appendProtoFloat32(message, 2, score)
		if piece.kind != 0 {
			message = appendProtoVarint(message, 3, uint64(piece.kind))
		}
		model = appendProtoBytes(model, 1, message)
	}
	var trainer []byte
	trainer = appendProtoVarint(trainer, 3, 2)  // model_type = BPE
	trainer = appendProtoVarint(trainer, 35, 1) // byte_fallback
	model = appendProtoBytes(model, 2, trainer)
	var normalizer []byte
	normalizer = appendProtoBytes(normalizer, 1, []byte("identity"))
	normalizer = appendProtoVarint(normalizer, 3, 0) // add_dummy_prefix
	normalizer = appendProtoVarint(normalizer, 4, 0) // remove_extra_whitespaces
	normalizer = appendProtoVarint(normalizer, 5, 1) // escape_whitespaces
	model = appendProtoBytes(model, 3, normalizer)
	return model
}

// testTokenizerPieces covers runes, merges, the space meta symbol, special
// tokens and every byte fallback piece.
func testTokenizerPieces() []sentencePiece {
	normal := func(text string) sentencePiece { return sentencePiece{text: text, kind: sentencePieceNormal} }
	pieces := []sentencePiece{
		{text: "<unk>", kind: sentencePieceUnknown},
		{text: "<bos>", kind: sentencePieceControl},
		{text: "<eos>", kind: sentencePieceControl},
		normal(sentencePieceSpace),
		normal("h"),
		normal("e"),
		normal("l"),
		normal("o"),
		normal("he"),
		normal("hel"),
		normal("hell"),
		normal("hello"),
		normal(sentencePieceSpace + "hello"),
	}
	for b := 0; b < 256; b++ {
		pieces = append(pieces, sentencePiece{text: bytePieceName(byte(b)), kind: sentencePieceByte})
	}
	return pieces
}

// bytePieceName mirrors the "<0x7F>" naming of byte fallback pieces.
func bytePieceName(value byte) string {
	const hex = "0123456789ABCDEF"
	return string([]byte{'<', '0', 'x', hex[value>>4], hex[value&0xF], '>'})
}

func TestSentencePieceEncode(t *testing.T) {
	tokenizer, err := ParseSentencePieceModel(testSentencePieceModel(t, testTokenizerPieces()))
	if err != nil {
		t.Fatalf("parse: %v", err)
	}

	id := func(piece string) int32 { return tokenizer.idByPiece[piece] }

	tests := []struct {
		name string
		text string
		want []int32
	}{
		{
			name: "longest merge wins",
			text: "hello",
			want: []int32{id("hello")},
		},
		{
			name: "space becomes the meta symbol",
			text: " hello",
			want: []int32{id(sentencePieceSpace + "hello")},
		},
		{
			name: "unmerged runes stay separate",
			text: "ho",
			want: []int32{id("h"), id("o")},
		},
		{
			name: "unknown characters fall back to bytes",
			text: "\u00e9", // é = 0xC3 0xA9, not a vocabulary rune
			want: []int32{id(bytePieceName(0xC3)), id(bytePieceName(0xA9))},
		},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			got := tokenizer.Encode(test.text)
			if len(got) != len(test.want) {
				t.Fatalf("Encode(%q) = %v, want %v", test.text, got, test.want)
			}
			for i := range got {
				if got[i] != test.want[i] {
					t.Fatalf("Encode(%q) = %v, want %v", test.text, got, test.want)
				}
			}
		})
	}
}

func TestSentencePieceEncodeDocumentAddsBOSAndEOS(t *testing.T) {
	tokenizer, err := ParseSentencePieceModel(testSentencePieceModel(t, testTokenizerPieces()))
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	got := tokenizer.EncodeDocument("hello")
	want := []int32{tokenizer.bosID, tokenizer.idByPiece["hello"], tokenizer.eosID}
	if len(got) != len(want) {
		t.Fatalf("EncodeDocument = %v, want %v", got, want)
	}
	for i := range got {
		if got[i] != want[i] {
			t.Fatalf("EncodeDocument = %v, want %v", got, want)
		}
	}
}

func TestSentencePieceRejectsNonBPEModel(t *testing.T) {
	model := testSentencePieceModel(t, testTokenizerPieces())
	// Drop the trainer spec: ModelProto then defaults to UNIGRAM, which this
	// tokenizer does not implement.
	var noTrainer []byte
	if err := protoFields(model, func(field protoField) error {
		if field.number != 2 {
			noTrainer = appendProtoBytes(noTrainer, field.number, field.bytes)
		}
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := ParseSentencePieceModel(noTrainer); err == nil {
		t.Fatal("expected an error for a non-BPE SentencePiece model")
	}
}
