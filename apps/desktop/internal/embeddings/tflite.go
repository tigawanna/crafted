package embeddings

import "errors"

// A .tflite file is a FlatBuffers Model (TensorFlow's schema.fbs). This file
// reads only what the embedding pipeline needs: the named signatures and the
// external weight files a model expects, so big models can keep their weights
// outside the FlatBuffers payload.

var (
	errNoTFLiteSubgraphs        = errors.New("embeddings: .tflite model has no subgraphs")
	errTFLiteSubgraphOutOfRange = errors.New("embeddings: .tflite signature points at a missing subgraph")
)

// TFLiteTensorRef describes one signature tensor.
type TFLiteTensorRef struct {
	// Name is the signature alias ("token_ids", "embeddings"), which is the
	// name Engine.Run takes in its Inputs map.
	Name string
	// TensorName is the tensor's own graph name, useful in errors.
	TensorName string
	// Index is the tensor index in the signature's subgraph.
	Index int
	// Shape is the static tensor shape, when the model declares one.
	Shape []int32
}

// TFLiteSignature is one named entry point of a model, such as
// "embedder_1x1" or "encoder_1x512".
type TFLiteSignature struct {
	Key           string
	SubgraphIndex int
	Inputs        []TFLiteTensorRef
	Outputs       []TFLiteTensorRef
}

// TFLiteExternalWeights is one external weight file a model references. The
// runtime looks for a file named GroupName next to the .tflite file.
type TFLiteExternalWeights struct {
	GroupName string
	// Bytes is the highest offset+length any tensor references: the span the
	// file must cover.
	Bytes uint64
}

// TFLiteModelInfo is the parsed subset of one model.
type TFLiteModelInfo struct {
	Signatures      []TFLiteSignature
	ExternalWeights []TFLiteExternalWeights
}

// ParseTFLiteModelInfo reads a model's signatures and external weight groups.
func ParseTFLiteModelInfo(model []byte) (*TFLiteModelInfo, error) {
	fb := newFlatBuffer(model)
	root, err := fb.root()
	if err != nil {
		return nil, err
	}
	// Model: version (0), operator_codes (1), subgraphs (2), description (3),
	// buffers (4), metadata_buffer (5), metadata (6), signature_defs (7),
	// external_buffer_groups (8), external_buffers (9).
	subgraphs, ok, err := fb.vectorField(root, 2)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, errNoTFLiteSubgraphs
	}
	subgraphCount, err := fb.vectorLen(subgraphs, 4)
	if err != nil {
		return nil, err
	}

	info := &TFLiteModelInfo{}
	if signatures, ok, err := fb.vectorField(root, 7); err != nil {
		return nil, err
	} else if ok {
		count, err := fb.vectorLen(signatures, 4)
		if err != nil {
			return nil, err
		}
		for i := 0; i < count; i++ {
			signature, err := parseTFLiteSignature(fb, signatures, i, subgraphs, subgraphCount)
			if err != nil {
				return nil, err
			}
			info.Signatures = append(info.Signatures, signature)
		}
	}

	groupNames, err := parseTFLiteExternalWeightGroups(fb, root)
	if err != nil {
		return nil, err
	}
	info.ExternalWeights, err = parseTFLiteExternalWeights(fb, root, groupNames)
	if err != nil {
		return nil, err
	}
	return info, nil
}

// parseTFLiteSignature resolves one SignatureDef table.
func parseTFLiteSignature(fb flatBuffer, signatures, index, subgraphs int, subgraphCount int) (TFLiteSignature, error) {
	def, err := fb.vectorTable(signatures, index)
	if err != nil {
		return TFLiteSignature{}, err
	}
	// SignatureDef: inputs (0), outputs (1), signature_key (2),
	// deprecated_tag (3), subgraph_index (4).
	key, _, err := fb.stringField(def, 2)
	if err != nil {
		return TFLiteSignature{}, err
	}
	subgraphIndex := 0
	if raw, ok, err := fb.uint32Field(def, 4); err != nil {
		return TFLiteSignature{}, err
	} else if ok {
		subgraphIndex = int(raw)
	}
	if subgraphIndex < 0 || subgraphIndex >= subgraphCount {
		return TFLiteSignature{}, errTFLiteSubgraphOutOfRange
	}
	subgraph, err := fb.vectorTable(subgraphs, subgraphIndex)
	if err != nil {
		return TFLiteSignature{}, err
	}
	signature := TFLiteSignature{Key: key, SubgraphIndex: subgraphIndex}
	signature.Inputs, err = parseTFLiteTensorMaps(fb, def, 0, subgraph)
	if err != nil {
		return TFLiteSignature{}, err
	}
	signature.Outputs, err = parseTFLiteTensorMaps(fb, def, 1, subgraph)
	if err != nil {
		return TFLiteSignature{}, err
	}
	return signature, nil
}

// parseTFLiteTensorMaps resolves a signature's TensorMap vector against the
// subgraph's tensor list, which is where the shape lives.
func parseTFLiteTensorMaps(fb flatBuffer, def int, field int, subgraph int) ([]TFLiteTensorRef, error) {
	maps, ok, err := fb.vectorField(def, field)
	if err != nil || !ok {
		return nil, err
	}
	count, err := fb.vectorLen(maps, 4)
	if err != nil {
		return nil, err
	}
	// SubGraph: tensors (0), inputs (1), outputs (2), operators (3), name (4).
	tensors, ok, err := fb.vectorField(subgraph, 0)
	if err != nil {
		return nil, err
	}
	tensorCount := 0
	if ok {
		tensorCount, err = fb.vectorLen(tensors, 4)
		if err != nil {
			return nil, err
		}
	}
	refs := make([]TFLiteTensorRef, 0, count)
	for i := 0; i < count; i++ {
		tensorMap, err := fb.vectorTable(maps, i)
		if err != nil {
			return nil, err
		}
		// TensorMap: name (0), tensor_index (1).
		alias, _, err := fb.stringField(tensorMap, 0)
		if err != nil {
			return nil, err
		}
		tensorIndex := 0
		if raw, ok, err := fb.uint32Field(tensorMap, 1); err != nil {
			return nil, err
		} else if ok {
			tensorIndex = int(raw)
		}
		ref := TFLiteTensorRef{Name: alias, Index: tensorIndex}
		if tensorIndex >= 0 && tensorIndex < tensorCount {
			tensor, err := fb.vectorTable(tensors, tensorIndex)
			if err != nil {
				return nil, err
			}
			if name, _, err := fb.stringField(tensor, 3); err == nil {
				ref.TensorName = name
			} else if err != nil {
				return nil, err
			}
			if shape, _, err := fb.int32VectorField(tensor, 0); err != nil {
				return nil, err
			} else {
				ref.Shape = shape
			}
		}
		refs = append(refs, ref)
	}
	return refs, nil
}

// parseTFLiteExternalWeightGroups reads the ExternalBufferGroup names.
func parseTFLiteExternalWeightGroups(fb flatBuffer, root int) ([]string, error) {
	groups, ok, err := fb.vectorField(root, 8)
	if err != nil || !ok {
		return nil, err
	}
	count, err := fb.vectorLen(groups, 4)
	if err != nil {
		return nil, err
	}
	names := make([]string, 0, count)
	for i := 0; i < count; i++ {
		group, err := fb.vectorTable(groups, i)
		if err != nil {
			return nil, err
		}
		// ExternalBufferGroup: name (0).
		name, _, err := fb.stringField(group, 0)
		if err != nil {
			return nil, err
		}
		names = append(names, name)
	}
	return names, nil
}

// parseTFLiteExternalWeights reads the ExternalBuffer slices and keeps, per
// group, the span that has to exist in the weights file.
func parseTFLiteExternalWeights(fb flatBuffer, root int, groupNames []string) ([]TFLiteExternalWeights, error) {
	buffers, ok, err := fb.vectorField(root, 9)
	if err != nil || !ok {
		return nil, err
	}
	count, err := fb.vectorLen(buffers, 4)
	if err != nil {
		return nil, err
	}
	spanByGroup := make(map[uint32]uint64)
	for i := 0; i < count; i++ {
		buffer, err := fb.vectorTable(buffers, i)
		if err != nil {
			return nil, err
		}
		// ExternalBuffer: id (0), group (1), offset (2), length (3), packing (4).
		group, _, err := fb.uint32Field(buffer, 1)
		if err != nil {
			return nil, err
		}
		offset, _, err := fb.uint64Field(buffer, 2)
		if err != nil {
			return nil, err
		}
		length, _, err := fb.uint64Field(buffer, 3)
		if err != nil {
			return nil, err
		}
		if end := offset + length; end > spanByGroup[group] {
			spanByGroup[group] = end
		}
	}
	weights := make([]TFLiteExternalWeights, 0, len(spanByGroup))
	for group, span := range spanByGroup {
		name := ""
		if int(group) < len(groupNames) {
			name = groupNames[group]
		}
		weights = append(weights, TFLiteExternalWeights{GroupName: name, Bytes: span})
	}
	return weights, nil
}
