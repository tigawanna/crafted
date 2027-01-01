package events

import (
	"encoding/json"
	"testing"
)

// FuzzDecode throws arbitrary bytes at the code that reads a push. `go test`
// runs only the examples below; scripts/fuzz.sh makes up new ones from them.
func FuzzDecode(f *testing.F) {
	const good = `[{"eventId":"e","collectionId":"resume","type":"insert","key":"r","payload":{"id":"r"},"previous":null,"txId":"t","clientId":"c","schemaVersion":1,"timestamp":1}]`
	for _, seed := range []string{good, `[]`, `null`, `[null]`, `[{}]`, `{"key":1}`, `[{"key":1e400,"KEY":"x"}]`, `[{"payload":{},"payload":[]}]`} {
		f.Add([]byte(seed))
	}
	f.Fuzz(func(t *testing.T, data []byte) {
		var batch []Event
		if json.Unmarshal(data, &batch) != nil || Validate(batch) != nil {
			return // refused, which is always a fine answer
		}
		for _, event := range batch {
			if event.EventID == "" || event.TxID == "" || event.ClientID == "" || event.CollectionID == "" || event.missing != "" {
				t.Fatalf("accepted an incomplete edit: %+v", event)
			}
		}
		// What is accepted goes to Postgres as JSON, and must survive the trip.
		encoded, err := json.Marshal(batch)
		if err != nil {
			t.Fatalf("accepted something that cannot be written: %v", err)
		}
		var again []Event
		if err := json.Unmarshal(encoded, &again); err != nil || Validate(again) != nil {
			t.Fatalf("does not read back: %v\n%s", err, encoded)
		}
		for i := range batch {
			if again[i].Key != batch[i].Key || again[i].EventID != batch[i].EventID || again[i].Timestamp != batch[i].Timestamp {
				t.Fatalf("changed on the way: %+v, then %+v", batch[i], again[i])
			}
		}
	})
}
