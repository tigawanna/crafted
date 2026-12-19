package embeddings

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestRestStopsOnCancel(t *testing.T) {
	start := time.Now()
	if err := rest(context.Background(), 20*time.Millisecond, 0.5); err != nil {
		t.Fatal(err)
	}
	if waited := time.Since(start); waited < 15*time.Millisecond {
		t.Fatalf("rested %v, want at least as long as the embed", waited)
	}

	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	start = time.Now()
	if err := rest(ctx, time.Hour, 0.5); !errors.Is(err, context.Canceled) {
		t.Fatalf("err = %v, want context.Canceled", err)
	}
	if time.Since(start) > 100*time.Millisecond {
		t.Fatal("a cancelled pass must not keep resting")
	}
}

func TestDutyDropsAsTheCPUHeatsUp(t *testing.T) {
	cases := []struct {
		temp float64
		ok   bool
		want float64
	}{
		{0, false, 0.5},
		{60, true, 0.5},
		{85, true, 1.0 / 3},
		{97, true, 0.2},
	}
	for _, c := range cases {
		if got := duty(c.temp, c.ok); got != c.want {
			t.Errorf("duty(%v, %v) = %v, want %v", c.temp, c.ok, got, c.want)
		}
	}
}

func TestThreadsScaleWithTheMachine(t *testing.T) {
	for cpus, want := range map[int]int{1: 1, 2: 1, 4: 1, 8: 2, 12: 3, 16: 4, 64: 4} {
		if got := threadsFor(cpus); got != want {
			t.Errorf("threadsFor(%d) = %d, want %d", cpus, got, want)
		}
	}
}
