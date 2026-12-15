package embeddings

import (
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"
)

// A .litertlm file is LiteRT-LM's model container: a small FlatBuffers header
// followed by aligned data sections (tokenizer, .tflite models, weights).
// EmbeddingGemma ships as one, so this file reads just enough of the format to
// pull those sections back out.
//
// Layout (from LiteRT-LM's schema/core/litertlm_header_schema.fbs):
//
//	"LITERTLM" | major, minor, patch (uint32 ×3) | padding (uint32)
//	header end offset (uint64) | FlatBuffers LiteRTLMMetaData | sections
//
// Each section is a byte range in the file; the header only describes them.
const (
	litertlmMagic = "LITERTLM"
	// litertlmHeaderPrefixSize covers the magic, version, padding and the
	// header end offset before the FlatBuffers header starts.
	litertlmHeaderPrefixSize = 32
	// litertlmMaxHeaderSize refuses absurd headers from corrupt files; real
	// ones are a few kilobytes.
	litertlmMaxHeaderSize = 64 << 20
)

// LitertLMSectionType is the AnySectionDataType enum of the .litertlm header.
type LitertLMSectionType uint8

const (
	LitertLMSectionGenericBinary     LitertLMSectionType = 1
	LitertLMSectionDeprecated        LitertLMSectionType = 2
	LitertLMSectionTFLiteModel       LitertLMSectionType = 3
	LitertLMSectionSentencePiece     LitertLMSectionType = 4
	LitertLMSectionLLMMetadata       LitertLMSectionType = 5
	LitertLMSectionHuggingFace       LitertLMSectionType = 6
	LitertLMSectionTFLiteWeights     LitertLMSectionType = 7
	LitertLMSectionEmbeddingMetadata LitertLMSectionType = 8
	LitertLMSectionExecutorMetadata  LitertLMSectionType = 9
	LitertLMSectionText2Speech       LitertLMSectionType = 10
	LitertLMSectionSpeech2Text       LitertLMSectionType = 11
	LitertLMSectionText2Image        LitertLMSectionType = 12
	LitertLMSectionAny2Any           LitertLMSectionType = 13
)

// String names the section type for errors and logs.
func (t LitertLMSectionType) String() string {
	switch t {
	case LitertLMSectionGenericBinary:
		return "GenericBinaryData"
	case LitertLMSectionDeprecated:
		return "Deprecated"
	case LitertLMSectionTFLiteModel:
		return "TFLiteModel"
	case LitertLMSectionSentencePiece:
		return "SP_Tokenizer"
	case LitertLMSectionLLMMetadata:
		return "LlmMetadataProto"
	case LitertLMSectionHuggingFace:
		return "HF_Tokenizer_Zlib"
	case LitertLMSectionTFLiteWeights:
		return "TFLiteWeights"
	case LitertLMSectionEmbeddingMetadata:
		return "EmbeddingMetadataProto"
	case LitertLMSectionExecutorMetadata:
		return "ExecutorMetadataProto"
	case LitertLMSectionText2Speech:
		return "Text2SpeechMetadataProto"
	case LitertLMSectionSpeech2Text:
		return "Speech2TextMetadataProto"
	case LitertLMSectionText2Image:
		return "Text2ImageMetadataProto"
	case LitertLMSectionAny2Any:
		return "Any2AnyMetadataProto"
	default:
		return fmt.Sprintf("SectionType(%d)", uint8(t))
	}
}

// LitertLMSection is one data section: a byte range plus its type and, for
// .tflite sections, the model type ("tf_lite_embedder", "tf_lite_text_encoder").
type LitertLMSection struct {
	Index     int
	Type      LitertLMSectionType
	ModelType string
	Begin     int64
	End       int64
}

// Size is the section's length in bytes.
func (s LitertLMSection) Size() int64 {
	return s.End - s.Begin
}

// LitertLMBundle is an open .litertlm file. Sections are read on demand, so
// the 165 MB bundle is never held in memory at once.
type LitertLMBundle struct {
	Path     string
	Size     int64
	Version  string
	Sections []LitertLMSection

	file *os.File
}

// OpenLitertLMBundle validates path's header and lists its sections.
func OpenLitertLMBundle(path string) (*LitertLMBundle, error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	info, err := file.Stat()
	if err != nil {
		file.Close()
		return nil, err
	}
	prefix := make([]byte, litertlmHeaderPrefixSize)
	if _, err := io.ReadFull(file, prefix); err != nil {
		file.Close()
		return nil, fmt.Errorf("embeddings: read LiteRT-LM header of %q: %w", path, err)
	}
	if string(prefix[:len(litertlmMagic)]) != litertlmMagic {
		file.Close()
		return nil, fmt.Errorf("embeddings: %q is not a .litertlm file (missing %q magic)", path, litertlmMagic)
	}
	major := binary.LittleEndian.Uint32(prefix[8:])
	minor := binary.LittleEndian.Uint32(prefix[12:])
	patch := binary.LittleEndian.Uint32(prefix[16:])
	headerEnd := binary.LittleEndian.Uint64(prefix[24:])
	if headerEnd < litertlmHeaderPrefixSize || headerEnd > uint64(info.Size()) {
		file.Close()
		return nil, fmt.Errorf("embeddings: %q header ends at %d, outside the %d-byte file", path, headerEnd, info.Size())
	}
	if headerEnd-litertlmHeaderPrefixSize > litertlmMaxHeaderSize {
		file.Close()
		return nil, fmt.Errorf("embeddings: %q header is %d bytes, larger than any valid bundle", path, headerEnd-litertlmHeaderPrefixSize)
	}
	header := make([]byte, headerEnd-litertlmHeaderPrefixSize)
	if _, err := file.ReadAt(header, litertlmHeaderPrefixSize); err != nil {
		file.Close()
		return nil, fmt.Errorf("embeddings: read LiteRT-LM header of %q: %w", path, err)
	}
	sections, err := parseLitertLMSections(header, info.Size())
	if err != nil {
		file.Close()
		return nil, fmt.Errorf("embeddings: %q: %w", path, err)
	}
	return &LitertLMBundle{
		Path:     path,
		Size:     info.Size(),
		Version:  fmt.Sprintf("%d.%d.%d", major, minor, patch),
		Sections: sections,
		file:     file,
	}, nil
}

// Close releases the underlying file.
func (b *LitertLMBundle) Close() error {
	if b.file == nil {
		return nil
	}
	err := b.file.Close()
	b.file = nil
	return err
}

// FindSection returns the first section of typ. modelType, when not empty, is
// matched case-insensitively against the section's model_type item, the way
// LiteRT-LM's own loader does.
func (b *LitertLMBundle) FindSection(typ LitertLMSectionType, modelType string) (LitertLMSection, bool) {
	for _, section := range b.Sections {
		if section.Type != typ {
			continue
		}
		if modelType != "" && !strings.EqualFold(section.ModelType, modelType) {
			continue
		}
		return section, true
	}
	return LitertLMSection{}, false
}

// ReadSection loads one section into memory. Use it for small sections such
// as the tokenizer; WriteSection streams big ones to disk instead.
func (b *LitertLMBundle) ReadSection(section LitertLMSection) ([]byte, error) {
	if b.file == nil {
		return nil, errors.New("embeddings: LiteRT-LM bundle is closed")
	}
	if section.Size() > int64(int(^uint(0)>>1)) {
		return nil, fmt.Errorf("embeddings: section %d is too large to load", section.Index)
	}
	data := make([]byte, section.Size())
	if _, err := b.file.ReadAt(data, section.Begin); err != nil {
		return nil, fmt.Errorf("embeddings: read section %d: %w", section.Index, err)
	}
	return data, nil
}

// WriteSection copies one section to w without loading it all into memory.
func (b *LitertLMBundle) WriteSection(w io.Writer, section LitertLMSection) error {
	if b.file == nil {
		return errors.New("embeddings: LiteRT-LM bundle is closed")
	}
	_, err := io.Copy(w, io.NewSectionReader(b.file, section.Begin, section.Size()))
	return err
}

// parseLitertLMSections walks the header's SectionMetadata vector.
func parseLitertLMSections(header []byte, fileSize int64) ([]LitertLMSection, error) {
	fb := newFlatBuffer(header)
	root, err := fb.root()
	if err != nil {
		return nil, err
	}
	// LiteRTLMMetaData: system_metadata (0), section_metadata (1).
	sectionMetadata, ok, err := fb.tableField(root, 1)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, fmt.Errorf("%w: LiteRT-LM header has no section metadata", errMalformedFlatBuffer)
	}
	objects, ok, err := fb.vectorField(sectionMetadata, 0)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, fmt.Errorf("%w: LiteRT-LM header has no sections", errMalformedFlatBuffer)
	}
	count, err := fb.vectorLen(objects, 4)
	if err != nil {
		return nil, err
	}
	sections := make([]LitertLMSection, 0, count)
	for i := 0; i < count; i++ {
		object, err := fb.vectorTable(objects, i)
		if err != nil {
			return nil, err
		}
		// SectionObject: items (0), begin_offset (1), end_offset (2), data_type (3).
		begin, _, err := fb.uint64Field(object, 1)
		if err != nil {
			return nil, err
		}
		end, _, err := fb.uint64Field(object, 2)
		if err != nil {
			return nil, err
		}
		dataType, _, err := fb.uint8Field(object, 3)
		if err != nil {
			return nil, err
		}
		if begin > end || int64(end) > fileSize {
			return nil, fmt.Errorf("%w: section %d spans [%d, %d) of a %d-byte file", errMalformedFlatBuffer, i, begin, end, fileSize)
		}
		modelType, err := readSectionModelType(fb, object)
		if err != nil {
			return nil, err
		}
		sections = append(sections, LitertLMSection{
			Index:     i,
			Type:      LitertLMSectionType(dataType),
			ModelType: modelType,
			Begin:     int64(begin),
			End:       int64(end),
		})
	}
	return sections, nil
}

// readSectionModelType pulls items["model_type"] out of a section. Items are
// KeyValuePair tables whose value is a VData union: a type tag plus a payload.
func readSectionModelType(fb flatBuffer, section int) (string, error) {
	items, ok, err := fb.vectorField(section, 0)
	if err != nil || !ok {
		return "", err
	}
	count, err := fb.vectorLen(items, 4)
	if err != nil {
		return "", err
	}
	for i := 0; i < count; i++ {
		item, err := fb.vectorTable(items, i)
		if err != nil {
			return "", err
		}
		key, ok, err := fb.stringField(item, 0)
		if err != nil {
			return "", err
		}
		if !ok || key != "model_type" {
			continue
		}
		// KeyValuePair: key (0), value_type (1), value (2). StringValue is
		// union member 9 and is itself a table with the string in field 0.
		const vdataStringValue = 9
		valueType, _, err := fb.uint8Field(item, 1)
		if err != nil {
			return "", err
		}
		if valueType != vdataStringValue {
			return "", nil
		}
		value, ok, err := fb.tableField(item, 2)
		if err != nil || !ok {
			return "", err
		}
		modelType, _, err := fb.stringField(value, 0)
		return modelType, err
	}
	return "", nil
}
