package server

import (
	"bytes"
	"math"
	"net/http"
	"net/url"
	"slices"
	"strings"

	"github.com/tigawanna/crafted/apps/sync/internal/account"
	"github.com/tigawanna/crafted/apps/sync/internal/admin"
	"github.com/tigawanna/crafted/apps/sync/internal/problem"
	"github.com/tigawanna/crafted/apps/sync/internal/stats"
	"github.com/tigawanna/crafted/apps/sync/internal/waitlist"
)

func (s *Server) adminStats(w http.ResponseWriter, r *http.Request, _ account.Account) {
	totals, err := stats.Read(r.Context(), s.db)
	respond(w, r, http.StatusOK, totals, err)
}

func (s *Server) adminUsers(w http.ResponseWriter, r *http.Request, _ account.Account) {
	users, err := s.admin.Users(r.Context())
	respond(w, r, http.StatusOK, users, err)
}

// searchText reads an optional search box.
func searchText(query url.Values, name string) (string, error) {
	search := strings.TrimSpace(query.Get(name))
	if len(search) > maxSearch {
		return "", problem.BadRequest(name + " is too long")
	}
	return search, nil
}

func eventFilter(query url.Values) (filter admin.EventFilter, err error) {
	filter = admin.EventFilter{UserID: query.Get("userId"), CollectionID: query.Get("collectionId")}
	if filter.Search, err = searchText(query, "q"); err != nil {
		return filter, err
	}
	if filter.Type, err = choice(query, "type", "insert", "update", "delete"); err != nil {
		return filter, err
	}
	filter.Applied, err = choice(query, "applied", "yes", "no")
	return filter, err
}

func (s *Server) adminEvents(w http.ResponseWriter, r *http.Request, _ account.Account) {
	query := r.URL.Query()
	filter, err := eventFilter(query)
	if err != nil {
		fail(w, r, err)
		return
	}
	order, known := admin.EventOrder(query.Get("sort"))
	if !known {
		fail(w, r, problem.BadRequest("sort must be a column and a direction, such as seq-desc"))
		return
	}
	page, pageSize, err := zeroBasedPage(query)
	if err != nil {
		fail(w, r, err)
		return
	}
	events, err := s.admin.Events(r.Context(), filter, order, page, pageSize)
	respond(w, r, http.StatusOK, events, err)
}

// zeroBasedPage reads ?page and ?pageSize of the two lists that count from 0.
func zeroBasedPage(query url.Values) (page, pageSize int, err error) {
	if page, err = whole(query, "page", 0, 0, math.MaxInt32); err != nil {
		return 0, 0, err
	}
	pageSize, err = whole(query, "pageSize", 50, 1, 200)
	return page, pageSize, err
}

func (s *Server) adminEventCollections(w http.ResponseWriter, r *http.Request, _ account.Account) {
	filter, err := eventFilter(r.URL.Query())
	if err != nil {
		fail(w, r, err)
		return
	}
	counts, err := s.admin.Collections(r.Context(), filter)
	respond(w, r, http.StatusOK, counts, err)
}

func (s *Server) adminEventUsers(w http.ResponseWriter, r *http.Request, _ account.Account) {
	counts, err := s.admin.EventUsers(r.Context())
	respond(w, r, http.StatusOK, counts, err)
}

func (s *Server) adminTables(w http.ResponseWriter, r *http.Request, _ account.Account) {
	tables, err := s.admin.Tables(r.Context())
	respond(w, r, http.StatusOK, tables, err)
}

func (s *Server) adminTable(w http.ResponseWriter, r *http.Request, _ account.Account) {
	page, pageSize, err := zeroBasedPage(r.URL.Query())
	if err != nil {
		fail(w, r, err)
		return
	}
	search, err := searchText(r.URL.Query(), "q")
	if err != nil {
		fail(w, r, err)
		return
	}
	rows, err := s.admin.Rows(r.Context(), r.PathValue("table"), search, page, pageSize)
	respond(w, r, http.StatusOK, rows, err)
}

func (s *Server) adminRow(w http.ResponseWriter, r *http.Request, _ account.Account) {
	row, err := s.admin.Row(r.Context(), r.PathValue("table"), r.PathValue("rowKey"))
	respond(w, r, http.StatusOK, row, err)
}

func (s *Server) updateAdminRow(w http.ResponseWriter, r *http.Request, user account.Account) {
	body, err := readBody[struct {
		Values map[string]*string `json:"values"`
	}](w, r)
	if err != nil {
		fail(w, r, err)
		return
	}
	table, key := r.PathValue("table"), r.PathValue("rowKey")
	// Only the column names go in the log: the values may be private.
	columns := []string{}
	for column := range body.Values {
		columns = append(columns, column)
	}
	slices.Sort(columns)
	change, err := audited(r, user, "update-row", map[string]any{"table": table, "rowKey": key, "columns": columns},
		func() (admin.RowChange, error) { return s.admin.UpdateRow(r.Context(), table, key, body.Values) })
	respond(w, r, http.StatusOK, change, err)
}

func (s *Server) deleteAdminRow(w http.ResponseWriter, r *http.Request, user account.Account) {
	table, key := r.PathValue("table"), r.PathValue("rowKey")
	deletion, err := audited(r, user, "delete-row", map[string]any{"table": table, "rowKey": key},
		func() (admin.RowDeletion, error) { return s.admin.DeleteRow(r.Context(), table, key) })
	respond(w, r, http.StatusOK, deletion, err)
}

func (s *Server) adminWaitlist(w http.ResponseWriter, r *http.Request, _ account.Account) {
	query := r.URL.Query()
	var filter waitlist.Filter
	var err error
	if filter.Search, err = searchText(query, "q"); err != nil {
		fail(w, r, err)
		return
	}
	if filter.Status, err = choice(query, "status", "joined", "removed"); err != nil {
		fail(w, r, err)
		return
	}
	if filter.HasAccount, err = choice(query, "hasAccount", "true", "false"); err != nil {
		fail(w, r, err)
		return
	}
	page, err := pageRequest(r)
	if err != nil {
		fail(w, r, err)
		return
	}
	entries, err := s.waitlist.List(r.Context(), filter, page)
	respond(w, r, http.StatusOK, entries, err)
}

func (s *Server) adminWaitlistStats(w http.ResponseWriter, r *http.Request, _ account.Account) {
	counts, err := s.waitlist.Stats(r.Context())
	respond(w, r, http.StatusOK, counts, err)
}

// exportWaitlist builds the file in memory first, so that a failure halfway is
// an error and not a file with rows missing.
func (s *Server) exportWaitlist(w http.ResponseWriter, r *http.Request, user account.Account) {
	var file bytes.Buffer
	_, err := audited(r, user, "waitlist.export", nil, func() (int, error) {
		err := s.waitlist.Export(r.Context(), &file)
		return file.Len(), err
	})
	if err != nil {
		fail(w, r, err)
		return
	}
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="waitlist.csv"`)
	w.Write(file.Bytes())
}

func (s *Server) updateWaitlistEntry(w http.ResponseWriter, r *http.Request, user account.Account) {
	change, err := readBody[waitlist.Change](w, r)
	if err != nil {
		fail(w, r, err)
		return
	}
	id := r.PathValue("id")
	entry, err := audited(r, user, "waitlist.admin-update",
		map[string]any{"id": id, "status": change.Status, "userId": string(change.UserID)},
		func() (any, error) { return s.waitlist.Update(r.Context(), id, change) })
	respond(w, r, http.StatusOK, map[string]any{"entry": entry}, err)
}
