package events

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestDecodeEvent(t *testing.T) {
	const good = `{"eventId":"e","collectionId":"resume","type":"insert","key":"r","payload":{"id":"r"},"previous":null,"txId":"t","clientId":"c","schemaVersion":2,"timestamp":3,"baseVersion":null}`
	// decode runs the same two steps as a push.
	decode := func(body string) (Event, error) {
		var batch []Event
		if err := json.Unmarshal([]byte("["+body+"]"), &batch); err != nil {
			return Event{}, err
		}
		return batch[0], Validate(batch)
	}

	event, err := decode(good)
	if err != nil {
		t.Fatal(err)
	}
	if event.EventID != "e" || event.CollectionID != "resume" || event.Type != "insert" || event.Key != "r" ||
		string(event.Payload) != `{"id":"r"}` || event.TxID != "t" || event.ClientID != "c" ||
		event.SchemaVersion != 2 || event.Timestamp != 3 {
		t.Fatalf("a field was lost: %+v", event)
	}

	for _, test := range []struct{ name, old, new, want string }{
		{"no key", `"key":"r",`, ``, "key is required"},
		{"null key", `"key":"r"`, `"key":null`, "key is required"},
		{"no schema version", `"schemaVersion":2,`, ``, "schemaVersion is required"},
		{"null schema version", `"schemaVersion":2`, `"schemaVersion":null`, "schemaVersion is required"},
		{"no timestamp", `"timestamp":3,`, ``, "timestamp is required"},
		{"key is an object", `"key":"r"`, `"key":{}`, "key must be a string or a number"},
		// Zero values that were really sent are fine, as they are in Nest.
		{"empty key", `"key":"r"`, `"key":""`, ""},
		{"number key", `"key":"r"`, `"key":7`, ""},
		{"zero timestamp", `"timestamp":3`, `"timestamp":0`, ""},
		{"no previous", `"previous":null,`, ``, ""},
	} {
		t.Run(test.name, func(t *testing.T) {
			_, err := decode(strings.Replace(good, test.old, test.new, 1))
			if test.want == "" && err != nil {
				t.Fatalf("refused: %v", err)
			}
			if test.want != "" && (err == nil || !strings.Contains(err.Error(), test.want)) {
				t.Fatalf("got %v, want %q", err, test.want)
			}
		})
	}
}
