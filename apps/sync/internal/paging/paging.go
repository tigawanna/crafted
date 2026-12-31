// Package paging is the page arithmetic the numbered lists share.
package paging

// Request asks for one page. Page counts from 1.
type Request struct {
	Page    int
	PerPage int
}

// Info tells the client where it is in the list.
type Info struct {
	Page       int `json:"page"`
	PerPage    int `json:"perPage"`
	Total      int `json:"total"`
	TotalPages int `json:"totalPages"`
}

// Limit and Offset are the numbers a query needs.
func (r Request) Limit() int64  { return int64(r.PerPage) }
func (r Request) Offset() int64 { return int64(r.Page-1) * int64(r.PerPage) }

// Info describes the page once the total is known. An empty list has one page.
func (r Request) Info(total int) Info {
	pages := max(1, (total+r.PerPage-1)/r.PerPage) // whole-number division, rounded up
	return Info{Page: r.Page, PerPage: r.PerPage, Total: total, TotalPages: pages}
}
