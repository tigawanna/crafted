package compaction

import (
	"errors"
	"fmt"
	"strconv"
	"time"
)

// FromEnv reads the weekly job's settings. It only deletes when
// COMPACTION_DRY_RUN is exactly "false": forgetting the setting is harmless.
func FromEnv(getenv func(string) string) (Options, error) {
	var errs []error
	number := func(name string) int {
		raw := getenv(name)
		if raw == "" {
			return 0 // the default
		}
		value, err := strconv.Atoi(raw)
		if err != nil || value < 1 {
			errs = append(errs, fmt.Errorf("%s must be a positive whole number", name))
		}
		return value
	}
	options := Options{
		Retention:        time.Duration(number("COMPACTION_RETENTION_MS")) * time.Millisecond,
		DryRun:           getenv("COMPACTION_DRY_RUN") != "false",
		MaxUsers:         number("COMPACTION_MAX_USERS"),
		MaxEventsPerUser: number("COMPACTION_MAX_EVENTS_PER_USER"),
		TimeBudget:       time.Duration(number("COMPACTION_TIME_BUDGET_MS")) * time.Millisecond,
	}
	return options, errors.Join(errs...)
}
