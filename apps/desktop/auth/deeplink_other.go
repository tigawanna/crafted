//go:build !linux

package auth

// schemeRegistered assumes the installer registered the scheme (NSIS on
// Windows, Info.plist on macOS). Dev runs are caught by FRONTEND_DEVSERVER_URL.
func schemeRegistered(string) bool {
	return true
}
