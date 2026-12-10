module github.com/tigawanna/crafted/apps/desktop

go 1.26.0

require (
	github.com/adrg/xdg v0.5.3
	github.com/pocketbase/dbx v1.12.0
	github.com/tigawanna/locally-first/packages/event-sourced-go v0.0.0
	github.com/wailsapp/wails/v3 v3.0.0
	github.com/zalando/go-keyring v0.2.8
	turso.tech/database/tursogo v0.8.4
)

require (
	github.com/coder/websocket v1.8.14 // indirect
	github.com/danieljoos/wincred v1.2.3 // indirect
	github.com/ebitengine/purego v0.9.1 // indirect
	github.com/go-ole/go-ole v1.3.0 // indirect
	github.com/godbus/dbus/v5 v5.2.2 // indirect
	github.com/mattn/go-colorable v0.1.14 // indirect
	github.com/mattn/go-isatty v0.0.24 // indirect
	github.com/tursodatabase/turso-go-platform-libs v0.8.4 // indirect
	golang.org/x/sys v0.49.0 // indirect
)

replace github.com/tigawanna/locally-first/packages/event-sourced-go => ../../../../npm/locally-first/packages/event-sourced-go
