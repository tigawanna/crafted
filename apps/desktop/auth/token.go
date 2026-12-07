package auth

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"strings"
)

// User is the identity shown in the desktop UI. It is read from the ID
// token Firebase just returned over TLS; Nest still verifies every token.
type User struct {
	UID           string `json:"uid"`
	Email         string `json:"email"`
	Name          string `json:"name"`
	Picture       string `json:"picture"`
	EmailVerified bool   `json:"emailVerified"`
}

type idTokenClaims struct {
	Sub           string `json:"sub"`
	UserID        string `json:"user_id"`
	Email         string `json:"email"`
	Name          string `json:"name"`
	Picture       string `json:"picture"`
	EmailVerified bool   `json:"email_verified"`
}

func readIDToken(idToken string) (idTokenClaims, error) {
	parts := strings.Split(idToken, ".")
	if len(parts) != 3 {
		return idTokenClaims{}, errors.New("malformed id token")
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return idTokenClaims{}, errors.New("malformed id token payload")
	}
	var claims idTokenClaims
	if err := json.Unmarshal(payload, &claims); err != nil {
		return idTokenClaims{}, errors.New("malformed id token claims")
	}
	return claims, nil
}

func uidFromIDToken(idToken string) (string, error) {
	claims, err := readIDToken(idToken)
	if err != nil {
		return "", err
	}
	if claims.UserID != "" {
		return claims.UserID, nil
	}
	if claims.Sub != "" {
		return claims.Sub, nil
	}
	return "", errors.New("id token has no subject")
}

func userFromIDToken(idToken string) (User, error) {
	claims, err := readIDToken(idToken)
	if err != nil {
		return User{}, err
	}
	uid := claims.UserID
	if uid == "" {
		uid = claims.Sub
	}
	return User{
		UID:           uid,
		Email:         claims.Email,
		Name:          claims.Name,
		Picture:       claims.Picture,
		EmailVerified: claims.EmailVerified,
	}, nil
}
