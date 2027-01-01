// Package testdb gives each test its own throwaway Postgres database, built
// from the real Drizzle migrations. That is what catches a query that no
// longer matches the schema, including the few written as plain SQL.
package testdb

import (
	"encoding/json"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/pocketbase/dbx"
	"github.com/tigawanna/crafted/apps/go-api/internal/database"
	"github.com/tigawanna/crafted/apps/go-api/internal/models"
)

// Open creates a migrated database and drops it when the test ends. Without
// POSTGRES_URL the test is skipped; scripts/test-e2e.sh sets it to PGBoxDB.
func Open(t testing.TB) *dbx.DB {
	t.Helper() // failures are reported at the caller's line, not here
	db, _ := OpenURL(t)
	return db
}

// OpenURL is Open for a test that starts the real server, which needs the
// address of the database as well.
func OpenURL(t testing.TB) (*dbx.DB, string) {
	t.Helper()
	raw := os.Getenv("POSTGRES_URL")
	if raw == "" {
		t.Skip("needs a database: run scripts/test-e2e.sh")
	}
	address, err := url.Parse(raw)
	if err != nil {
		t.Fatal("POSTGRES_URL is not a URL")
	}
	// Tests create, flood and drop databases. A hosted server, such as the one
	// in .env, must never be on the receiving end of that.
	if !onThisComputer(address) {
		t.Fatalf("refusing to test against %s: tests only run on a disposable Postgres on this computer (scripts/test-e2e.sh)", address.Hostname())
	}
	admin := open(t, raw, 1)
	name := "sync_test_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	exec(t, admin, `CREATE DATABASE "`+name+`"`)

	address.Path = "/" + name
	db := open(t, address.String(), 10)
	// Cleanups run last in, first out: close the test's pool, drop its
	// database, then close the admin connection.
	t.Cleanup(func() { admin.Close() })
	t.Cleanup(func() { exec(t, admin, `DROP DATABASE "`+name+`" WITH (FORCE)`) })
	t.Cleanup(func() { db.Close() })
	migrate(t, db)
	return db, address.String()
}

// onThisComputer is true only when every place the URL names a server points at
// this machine. Postgres URLs can also name one in ?host= or ?hostaddr=, and
// that one wins.
func onThisComputer(address *url.URL) bool {
	hosts := []string{address.Hostname()}
	hosts = append(hosts, address.Query()["host"]...)
	hosts = append(hosts, address.Query()["hostaddr"]...)
	return !slices.ContainsFunc(hosts, func(host string) bool {
		return host != "localhost" && host != "127.0.0.1" && host != "::1"
	})
}

func open(t testing.TB, address string, poolMax int) *dbx.DB {
	t.Helper()
	db, err := database.Open(address, poolMax)
	if err != nil {
		t.Fatal(err)
	}
	return db
}

func exec(t testing.TB, db *dbx.DB, statement string) {
	t.Helper()
	// Straight to database/sql: dbx would read {:name} and [[col]] in
	// migration files as its own placeholders.
	if _, err := db.DB().Exec(statement); err != nil {
		t.Fatalf("%v\nin: %.200s", err, statement)
	}
}

// migrate runs the migrations in the order Drizzle's journal lists them.
func migrate(t testing.TB, db *dbx.DB) {
	t.Helper()
	folder := filepath.Join(RepoRoot(), "packages/db/src/postgres/migrations")
	journal, err := os.ReadFile(filepath.Join(folder, "meta/_journal.json"))
	if err != nil {
		t.Fatal(err)
	}
	var list struct {
		Entries []struct{ Tag string }
	}
	if err := json.Unmarshal(journal, &list); err != nil {
		t.Fatal(err)
	}
	for _, entry := range list.Entries {
		file, err := os.ReadFile(filepath.Join(folder, entry.Tag+".sql"))
		if err != nil {
			t.Fatal(err)
		}
		for _, statement := range strings.Split(string(file), "--> statement-breakpoint") {
			if strings.TrimSpace(statement) != "" {
				exec(t, db, statement)
			}
		}
	}
}

// RepoRoot finds the repository from this source file's own location.
func RepoRoot() string {
	_, file, _, _ := runtime.Caller(0)
	return filepath.Join(filepath.Dir(file), "../../../..")
}

// AddUser inserts a verified user. tier "" means no premium plan.
func AddUser(t testing.TB, db *dbx.DB, id, tier string) {
	t.Helper()
	insert(t, db, models.User{}.TableName(), dbx.Params{
		models.UserCols.ID: id, models.UserCols.Name: id, models.UserCols.Email: id + "@example.test",
		models.UserCols.EmailVerified: true, models.UserCols.Role: "user",
	})
	insert(t, db, models.AuthIdentity{}.TableName(), dbx.Params{
		models.AuthIdentityCols.ID: uuid.NewString(), models.AuthIdentityCols.Provider: "firebase",
		models.AuthIdentityCols.Subject: "firebase-" + id, models.AuthIdentityCols.UserID: id,
	})
	if tier == "" {
		return
	}
	insert(t, db, models.UserEntitlement{}.TableName(), dbx.Params{
		models.UserEntitlementCols.ID: uuid.NewString(), models.UserEntitlementCols.UserID: id,
		models.UserEntitlementCols.Code: "premium", models.UserEntitlementCols.Tier: tier,
		models.UserEntitlementCols.Status: "active", models.UserEntitlementCols.Source: "admin",
	})
}

func insert(t testing.TB, db *dbx.DB, table string, values dbx.Params) {
	t.Helper()
	if _, err := db.Insert(table, values).Execute(); err != nil {
		t.Fatal(err)
	}
}
