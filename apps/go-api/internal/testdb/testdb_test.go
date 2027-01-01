package testdb

import (
	"net/url"
	"testing"
)

func TestOnlyThisComputerCounts(t *testing.T) {
	for address, want := range map[string]bool{
		"postgresql://u:p@127.0.0.1:55430/x":                          true,
		"postgresql://u:p@localhost/x":                                true,
		"postgresql://u:p@[::1]:5432/x":                               true,
		"postgresql://u:p@db-pooler.eu-central-1.aws.neon.tech/x":     false,
		"postgresql://u:p@localhost.evil.test/x":                      false,
		"postgresql://u:p@127.0.0.1:1,db.neon.tech:5432/x":            false,
		"postgresql://u:p@localhost/x?host=db.neon.tech":              false,
		"postgresql://u:p@localhost/x?sslmode=a&hostaddr=203.0.113.7": false,
		"postgresql:///x": false, // the host then comes from PGHOST
	} {
		parsed, err := url.Parse(address)
		if err != nil {
			continue // Open refuses these before it gets this far
		}
		if got := onThisComputer(parsed); got != want {
			t.Errorf("%s: got %v", address, got)
		}
	}
}
