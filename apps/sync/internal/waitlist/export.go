package waitlist

import (
	"context"
	"encoding/csv"
	"fmt"
	"io"
	"strings"
	"time"
)

// Export writes the whole list as CSV, oldest first.
func (s Service) Export(ctx context.Context, out io.Writer) error {
	var entries []Entry
	if err := s.entries(ctx).OrderBy("w." + cols.CreatedAt).All(&entries); err != nil {
		return fmt.Errorf("export waitlist: %w", err)
	}
	// The error of each Write is kept inside the writer; Error returns it.
	writer := csv.NewWriter(out)
	writer.Write([]string{"email", "name", "status", "source", "userId", "userEmail", "consentAt", "createdAt"})
	for _, entry := range entries {
		writer.Write([]string{
			safeCell(entry.Email), safeCell(orEmpty(entry.Name)), entry.Status, entry.Source,
			orEmpty(entry.UserID), safeCell(orEmpty(entry.UserEmail)),
			entry.ConsentAt.Format(time.RFC3339), entry.CreatedAt.Format(time.RFC3339),
		})
	}
	writer.Flush()
	return writer.Error()
}

// safeCell stops a spreadsheet from running text a stranger typed into the
// public form: a cell that starts with one of these is read as a formula.
func safeCell(text string) string {
	if text != "" && strings.ContainsRune("=+-@\t\r", rune(text[0])) {
		return "'" + text
	}
	return text
}

func orEmpty(text *string) string {
	if text == nil {
		return ""
	}
	return *text
}
