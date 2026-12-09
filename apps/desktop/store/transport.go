package store

import (
	"context"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// NewHTTPTransport talks to Nest's /api/sync/events (directly or through the
// API Gateway). token returns the current Firebase ID token, or "" when signed
// out; requests then go without Authorization and the server refuses them.
//
// The return type is the es.Transport interface while the value is an
// es.HTTPTransport struct. Go interfaces are satisfied implicitly: any type
// with the right methods counts, with no `implements` keyword. Tests use the
// same trick to pass mocksync's fake backend instead.
func NewHTTPTransport(apiBaseURL string, token func() (string, error)) es.Transport {
	url := apiBaseURL + "/api/sync/events"
	return es.HTTPTransport{
		PushURL: url,
		PullURL: url,
		// Called before every request, so a refreshed token is always used.
		Headers: func(context.Context) (map[string]string, error) {
			value, err := token()
			if err != nil || value == "" {
				// nil map + nil error = "no extra headers"; nil map + err = fail.
				return nil, err
			}
			return map[string]string{"Authorization": "Bearer " + value}, nil
		},
	}
}
