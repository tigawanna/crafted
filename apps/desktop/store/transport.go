package store

import (
	"context"

	es "github.com/tigawanna/locally-first/packages/event-sourced-go"
)

// NewHTTPTransport talks to Nest's /api/sync/events (directly or through the
// API Gateway). token returns the current Firebase ID token, or "" when signed
// out; requests then go without Authorization and the server refuses them.
func NewHTTPTransport(apiBaseURL string, token func() (string, error)) es.Transport {
	url := apiBaseURL + "/api/sync/events"
	return es.HTTPTransport{
		PushURL: url,
		PullURL: url,
		Headers: func(context.Context) (map[string]string, error) {
			value, err := token()
			if err != nil || value == "" {
				return nil, err
			}
			return map[string]string{"Authorization": "Bearer " + value}, nil
		},
	}
}
