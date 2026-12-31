package server

import (
	"net/http"
	"slices"

	"github.com/tigawanna/crafted/apps/sync/internal/account"
	"github.com/tigawanna/crafted/apps/sync/internal/admin"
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
