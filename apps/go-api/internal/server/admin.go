package server

import (
	"math"
	"net/http"
	"net/url"
	"strings"

	"github.com/tigawanna/crafted/apps/go-api/internal/account"
	"github.com/tigawanna/crafted/apps/go-api/internal/admin"
	"github.com/tigawanna/crafted/apps/go-api/internal/problem"
	"github.com/tigawanna/crafted/apps/go-api/internal/stats"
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
