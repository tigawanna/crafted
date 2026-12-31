import { clientEnv } from "@/lib/env/client-env";
import { createFirebaseAuthGateway } from "@/lib/firebase/auth";
import { firebaseConfig } from "@/lib/firebase/config";
import { githubTokenStore } from "@/services/github/token-store";
import { createFirebaseAdapter } from "./firebase/adapter";

export const authService = createFirebaseAdapter({
  gateway: createFirebaseAuthGateway({
    config: {
      ...firebaseConfig,
      projectId: clientEnv.VITE_FIREBASE_PROJECT_ID ?? firebaseConfig.projectId,
    },
    emulatorHost: clientEnv.VITE_FIREBASE_AUTH_EMULATOR_HOST,
  }),
  githubTokens: githubTokenStore,
});

export { AuthError } from "./types";
export type {
  AuthClaims,
  AuthProvider,
  AuthResult,
  AuthService,
  AuthSnapshot,
  AuthUser,
  OAuthInput,
  OAuthProvider,
  PasswordInput,
  PremiumClaims,
  SignupInput,
} from "./types";
