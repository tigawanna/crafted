package server

import (
	"net/http"
	"slices"
	"strconv"

	"github.com/tigawanna/crafted/apps/go-api/internal/account"
	"github.com/tigawanna/crafted/apps/go-api/internal/admin"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
)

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

func (s *Server) previewTruncate(w http.ResponseWriter, r *http.Request, _ account.Account) {
	query := r.URL.Query()
	var cutoff *admin.Cutoff // nil means every row
	if query.Has("column") || query.Has("before") {
		before, err := strconv.ParseInt(query.Get("before"), 10, 64)
		if err != nil || query.Get("column") == "" {
			fail(w, r, problem.BadRequest("column and before must be supplied together, before in Unix milliseconds"))
			return
		}
		cutoff = &admin.Cutoff{Column: query.Get("column"), Before: &before}
	}
	preview, err := s.admin.PreviewTruncate(r.Context(), r.PathValue("table"), cutoff)
	respond(w, r, http.StatusOK, preview, err)
}

func (s *Server) truncateAdminTable(w http.ResponseWriter, r *http.Request, user account.Account) {
	body, err := readBody[struct {
		Confirm string        `json:"confirm"`
		Cutoff  *admin.Cutoff `json:"cutoff"`
	}](w, r)
	if err != nil {
		fail(w, r, err)
		return
	}
	table := r.PathValue("table")
	done, err := audited(r, user, "truncate-table", map[string]any{"table": table, "cutoff": body.Cutoff},
		func() (admin.Truncation, error) {
			return s.admin.Truncate(r.Context(), table, body.Confirm, body.Cutoff)
		})
	respond(w, r, http.StatusOK, done, err)
}
