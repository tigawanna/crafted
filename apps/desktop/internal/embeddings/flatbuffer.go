package embeddings

import (
	"encoding/binary"
	"errors"
	"fmt"
)

// errMalformedFlatBuffer wraps every parse error from a model file: a
// truncated download or a file of the wrong format should read as corrupt
// data, not as a panic deep inside a reader.
var errMalformedFlatBuffer = errors.New("embeddings: malformed flatbuffer")

// flatBuffer is a bounds-checked reader for FlatBuffers-encoded data, the
// format of both .tflite models and the .litertlm header.
//
// FlatBuffers stores a table as a position plus a signed offset back to its
// vtable; the vtable is a list of field offsets. A field that was not written
// has no vtable entry at all, which is why every getter returns an ok flag
// instead of a zero value: 0 is a valid offset.
type flatBuffer struct {
	data []byte
}

func newFlatBuffer(data []byte) flatBuffer {
	return flatBuffer{data: data}
}

// root returns the position of the root table, stored as a uoffset at byte 0.
// The receiver is a value (fb flatBuffer), not a pointer: the struct holds
// only a slice header, so copying it is cheap and the bytes are shared.
// Errors wrap errMalformedFlatBuffer with %w, so callers can test for it
// with errors.Is however much context is added on the way up.
func (fb flatBuffer) root() (int, error) {
	if len(fb.data) < 4 {
		return 0, fmt.Errorf("%w: %d bytes is too short for a root offset", errMalformedFlatBuffer, len(fb.data))
	}
	root := int(binary.LittleEndian.Uint32(fb.data))
	if root < 4 || root >= len(fb.data) {
		return 0, fmt.Errorf("%w: root table %d is outside %d bytes", errMalformedFlatBuffer, root, len(fb.data))
	}
	return root, nil
}

// uoffset reads the unsigned offset stored at at and returns the position it
// points to. FlatBuffers offsets are relative to where they are stored, which
// keeps tables relocatable.
func (fb flatBuffer) uoffset(at int) (int, error) {
	if at < 0 || at+4 > len(fb.data) {
		return 0, fmt.Errorf("%w: offset at %d is outside %d bytes", errMalformedFlatBuffer, at, len(fb.data))
	}
	target := at + int(binary.LittleEndian.Uint32(fb.data[at:]))
	if target < 0 || target >= len(fb.data) {
		return 0, fmt.Errorf("%w: offset at %d points to %d, outside %d bytes", errMalformedFlatBuffer, at, target, len(fb.data))
	}
	return target, nil
}

// field locates field index of table. ok is false when the field is absent.
func (fb flatBuffer) field(table, index int) (pos int, ok bool, err error) {
	if table < 0 || table+4 > len(fb.data) {
		return 0, false, fmt.Errorf("%w: table %d is outside %d bytes", errMalformedFlatBuffer, table, len(fb.data))
	}
	vtable := table - int(int32(binary.LittleEndian.Uint32(fb.data[table:])))
	if vtable < 0 || vtable+4 > len(fb.data) {
		return 0, false, fmt.Errorf("%w: vtable %d of table %d is outside %d bytes", errMalformedFlatBuffer, vtable, table, len(fb.data))
	}
	vtableLen := int(binary.LittleEndian.Uint16(fb.data[vtable:]))
	if vtable+vtableLen > len(fb.data) {
		return 0, false, fmt.Errorf("%w: vtable at %d runs past %d bytes", errMalformedFlatBuffer, vtable, len(fb.data))
	}
	slot := 4 + 2*index
	if slot+2 > vtableLen {
		return 0, false, nil
	}
	relative := int(binary.LittleEndian.Uint16(fb.data[vtable+slot:]))
	if relative == 0 {
		return 0, false, nil
	}
	pos = table + relative
	if pos < 0 || pos >= len(fb.data) {
		return 0, false, fmt.Errorf("%w: field %d of table %d is outside %d bytes", errMalformedFlatBuffer, index, table, len(fb.data))
	}
	return pos, true, nil
}

// uint8Field reads a uint8 scalar field.
func (fb flatBuffer) uint8Field(table, index int) (uint8, bool, error) {
	pos, ok, err := fb.field(table, index)
	if err != nil || !ok {
		return 0, ok, err
	}
	if pos+1 > len(fb.data) {
		return 0, false, fmt.Errorf("%w: uint8 at %d runs past %d bytes", errMalformedFlatBuffer, pos, len(fb.data))
	}
	return fb.data[pos], true, nil
}

// uint32Field reads a uint32 scalar field.
func (fb flatBuffer) uint32Field(table, index int) (uint32, bool, error) {
	pos, ok, err := fb.field(table, index)
	if err != nil || !ok {
		return 0, ok, err
	}
	if pos+4 > len(fb.data) {
		return 0, false, fmt.Errorf("%w: uint32 at %d runs past %d bytes", errMalformedFlatBuffer, pos, len(fb.data))
	}
	return binary.LittleEndian.Uint32(fb.data[pos:]), true, nil
}

// uint64Field reads a uint64 scalar field.
func (fb flatBuffer) uint64Field(table, index int) (uint64, bool, error) {
	pos, ok, err := fb.field(table, index)
	if err != nil || !ok {
		return 0, ok, err
	}
	if pos+8 > len(fb.data) {
		return 0, false, fmt.Errorf("%w: uint64 at %d runs past %d bytes", errMalformedFlatBuffer, pos, len(fb.data))
	}
	return binary.LittleEndian.Uint64(fb.data[pos:]), true, nil
}

// offsetField follows a uoffset field (string, vector or table) to its target.
func (fb flatBuffer) offsetField(table, index int) (int, bool, error) {
	pos, ok, err := fb.field(table, index)
	if err != nil || !ok {
		return 0, ok, err
	}
	target, err := fb.uoffset(pos)
	return target, true, err
}

// vectorField returns the position of a vector field's length prefix.
func (fb flatBuffer) vectorField(table, index int) (int, bool, error) {
	return fb.offsetField(table, index)
}

// tableField follows a field that references another table.
func (fb flatBuffer) tableField(table, index int) (int, bool, error) {
	return fb.offsetField(table, index)
}

// vectorLen reads a vector's element count. elemSize is the size of one
// element in bytes, so the whole vector can be bounds-checked up front.
func (fb flatBuffer) vectorLen(vector, elemSize int) (int, error) {
	if vector < 0 || vector+4 > len(fb.data) {
		return 0, fmt.Errorf("%w: vector at %d is outside %d bytes", errMalformedFlatBuffer, vector, len(fb.data))
	}
	count := int(binary.LittleEndian.Uint32(fb.data[vector:]))
	if count < 0 || vector+4+count*elemSize > len(fb.data) {
		return 0, fmt.Errorf("%w: %d-element vector at %d runs past %d bytes", errMalformedFlatBuffer, count, vector, len(fb.data))
	}
	return count, nil
}

// vectorTable returns the table at index of a vector of tables.
func (fb flatBuffer) vectorTable(vector, index int) (int, error) {
	return fb.uoffset(vector + 4 + index*4)
}

// stringField reads a string field.
func (fb flatBuffer) stringField(table, index int) (string, bool, error) {
	pos, ok, err := fb.offsetField(table, index)
	if err != nil || !ok {
		return "", ok, err
	}
	s, err := fb.stringAt(pos)
	return s, true, err
}

// stringAt reads a length-prefixed string at pos.
func (fb flatBuffer) stringAt(pos int) (string, error) {
	if pos < 0 || pos+4 > len(fb.data) {
		return "", fmt.Errorf("%w: string at %d is outside %d bytes", errMalformedFlatBuffer, pos, len(fb.data))
	}
	length := int(binary.LittleEndian.Uint32(fb.data[pos:]))
	if length < 0 || pos+4+length > len(fb.data) {
		return "", fmt.Errorf("%w: %d-byte string at %d runs past %d bytes", errMalformedFlatBuffer, length, pos, len(fb.data))
	}
	return string(fb.data[pos+4 : pos+4+length]), nil
}

// int32VectorField reads a vector of int32 scalars (tensor shapes).
func (fb flatBuffer) int32VectorField(table, index int) ([]int32, bool, error) {
	vector, ok, err := fb.vectorField(table, index)
	if err != nil || !ok {
		return nil, ok, err
	}
	count, err := fb.vectorLen(vector, 4)
	if err != nil {
		return nil, true, err
	}
	values := make([]int32, count)
	for i := range values {
		values[i] = int32(binary.LittleEndian.Uint32(fb.data[vector+4+i*4:]))
	}
	return values, true, nil
}
