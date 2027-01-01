// Package database opens the Postgres connection every other package shares.
//
// Queries are written with pocketbase/dbx, the same query builder the desktop
// app uses, on top of the pgx driver. The few statements the builder cannot
// express go through dbx's NewQuery with bound parameters, each in its own
// named constant.
package database

import (
	"errors"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pocketbase/dbx"
)

// Open prepares a connection pool. It does not connect yet: database/sql dials
// on the first query, which keeps startup fast after scaling from zero.
func Open(url string, poolMax int) (*dbx.DB, error) {
	config, err := pgx.ParseConfig(url)
	if err != nil {
		// The parse error can quote the URL, password included, so drop it.
		return nil, errors.New("database: POSTGRES_URL is not a valid Postgres URL")
	}
	// Neon's pooler hands each transaction to any server connection, so a
	// statement prepared on one is missing on the next. This mode sends each
	// query in one round trip without leaving a named statement behind.
	config.DefaultQueryExecMode = pgx.QueryExecModeExec

	pool := stdlib.OpenDB(*config)
	pool.SetMaxOpenConns(poolMax)
	pool.SetMaxIdleConns(poolMax)
	return dbx.NewFromDB(pool, "pgx"), nil
}

// Postgres error codes: https://www.postgresql.org/docs/current/errcodes-appendix.html
const (
	uniqueViolation    = "23505"
	missingReference   = "23503"
	dataExceptionClass = "22"
	limitExceededClass = "54"
	badByteSequence    = "22021"
	badEscape          = "22P05" // the same null character, written \u0000 inside JSON
)

// IsUniqueViolation reports whether err is a duplicate key, which here means
// another request created the same row a moment earlier.
func IsUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	// errors.As walks the chain of wrapped errors and, on a match, points
	// pgErr at it. && stops at the first false, so pgErr is never nil here.
	return errors.As(err, &pgErr) && pgErr.Code == uniqueViolation
}

// IsMissingReference reports whether a row points at one that does not exist.
func IsMissingReference(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == missingReference
}

// IsRejected reports whether Postgres answered and refused the statement, as
// opposed to being unreachable. Only then is it worth trying smaller pieces.
func IsRejected(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr)
}

// IsBadData reports whether the values themselves can never be stored, such as
// a \u0000 inside a jsonb payload or an id too long for its index. Sending them
// again cannot help.
func IsBadData(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) &&
		(strings.HasPrefix(pgErr.Code, dataExceptionClass) || strings.HasPrefix(pgErr.Code, limitExceededClass))
}

// IsBadText reports whether Postgres refused text it has no way to hold: a null
// character, or bytes that are not UTF-8. Only a caller can have sent that.
func IsBadText(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && (pgErr.Code == badByteSequence || pgErr.Code == badEscape)
}

// Contains matches rows where the column's text holds the search text, ignoring
// case. column is a name from our own code; the search text stays a bound value.
//
// strpos looks for plain text. ILIKE would treat % and _ in it as wildcards.
func Contains(column, search string) dbx.Expression {
	return dbx.NewExp("strpos(lower(CAST("+column+" AS text)), lower({:search})) > 0", dbx.Params{"search": search})
}
