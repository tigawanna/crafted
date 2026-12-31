// Package problem is the error a caller is meant to read. Packages that do the
// work return one when the request itself is at fault; package server turns it
// into the JSON answer. Any other error is our fault and is only logged.
package problem

import "net/http"

// Error carries the status, a sentence for people and, when a client has to
// tell cases apart, a code.
type Error struct {
	Status  int
	Message string
	Code    string
}

// Error makes *Error satisfy the built-in error interface.
func (e *Error) Error() string { return e.Message }

// BadRequest is for input that can never work.
func BadRequest(message string) error {
	return &Error{Status: http.StatusBadRequest, Message: message}
}

// NotFound is for something that does not exist, or that is not the caller's.
func NotFound(message string) error {
	return &Error{Status: http.StatusNotFound, Message: message}
}

// Forbidden is for a caller who is known but may not do this.
func Forbidden(message, code string) error {
	return &Error{Status: http.StatusForbidden, Message: message, Code: code}
}
