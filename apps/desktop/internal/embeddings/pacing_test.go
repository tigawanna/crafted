package embeddings

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestRestMatchesBusyTimeAndStopsOnCancel(t *testing.T) {
	start := time.Now()
	if err := rest(context.Background(), 30*time.Millisecond); err != nil {
		t.Fatal(err)
	}
	if waited := time.Since(start); waited < 25*time.Millisecond {
		t.Fatalf("rested %v, want about 30ms at a 50%% duty", waited)
	}

	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	start = time.Now()
	if err := rest(ctx, time.Hour); !errors.Is(err, context.Canceled) {
		t.Fatalf("err = %v, want context.Canceled", err)
	}
	if time.Since(start) > 100*time.Millisecond {
		t.Fatal("a cancelled pass must not keep resting")
	}
}
