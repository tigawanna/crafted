// Package buildinfo holds facts about the running build that several packages
// need, without importing main (Go forbids importing package main).
package buildinfo

// Name is the product name shown in windows and logs.
const Name = "CraVfted"

// Version is the running release, without the "desktop-v" tag prefix.
//
// It is a var, not a const, because the linker can only overwrite package
// variables: the release workflow builds with
//
//	-ldflags "-X github.com/tigawanna/crafted/apps/desktop/internal/buildinfo.Version=0.2.0"
//
// Local and dev builds keep this zero release, so any published release
// counts as newer.
var Version = "0.0.0"
