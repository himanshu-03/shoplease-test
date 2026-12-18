package com.himanshu.shoplease;

import android.app.Activity;
import android.content.Context;
import android.os.CancellationSignal;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

@CapacitorPlugin(name = "NativeGoogleAuth")
public class NativeGoogleAuthPlugin extends Plugin {

    private String resolveWebClientId(PluginCall call) {
        String fromJs = call.getString("webClientId", "");
        if (fromJs != null && !fromJs.trim().isEmpty()) {
            return fromJs.trim();
        }
        Context ctx = getContext();
        String pkg = ctx.getPackageName();

        int manualRes = ctx.getResources().getIdentifier("google_web_client_id", "string", pkg);
        if (manualRes != 0) {
            String val = ctx.getString(manualRes).trim();
            if (!val.isEmpty()) return val;
        }

        int firebaseRes = ctx.getResources().getIdentifier("default_web_client_id", "string", pkg);
        if (firebaseRes != 0) {
            String val = ctx.getString(firebaseRes).trim();
            if (!val.isEmpty()) return val;
        }
        return "";
    }

    private void handleCredentialResult(PluginCall call, GetCredentialResponse result) {
        Credential credential = result.getCredential();
        if (credential instanceof CustomCredential
                && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
            try {
                GoogleIdTokenCredential googleCred = GoogleIdTokenCredential.createFrom(credential.getData());
                JSObject ret = new JSObject();
                ret.put("idToken", googleCred.getIdToken());
                ret.put("email", googleCred.getId());
                ret.put("displayName", googleCred.getDisplayName() != null ? googleCred.getDisplayName() : "");
                call.resolve(ret);
            } catch (Exception ex) {
                call.reject("Could not parse Google ID token: " + ex.getMessage(), ex);
            }
        } else {
            call.reject("Unsupported credential type returned by Google.");
        }
    }

    private void rejectWithDiagnostic(PluginCall call, Activity activity, GetCredentialException e) {
        String rawMsg = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
        String lower = rawMsg.toLowerCase();

        if (e instanceof GetCredentialCancellationException) {
            // Surface Play Services cooldown / non-user cancellation errors instead of masking them
            if (lower.contains("blocked") || lower.contains("28444") || lower.contains("developer") || lower.contains("exception") || (!lower.contains("cancel") && !lower.contains("user"))) {
                call.reject("Google Sign-In cancelled by Google Play Services: " + rawMsg, e);
            } else {
                call.reject("Google Sign-In was cancelled.", e);
            }
            return;
        }

        if (e instanceof NoCredentialException
                || rawMsg.contains("28444")
                || lower.contains("developer")
                || lower.contains("cannot find a matching credential")) {
            call.reject(
                    "Google Sign-In could not verify this APK (" + activity.getPackageName() + "). "
                            + "Ensure this build's signing SHA-1 is added in Firebase Console → Android App ("
                            + activity.getPackageName() + "). Details: " + rawMsg,
                    e
            );
            return;
        }
        call.reject(rawMsg, e);
    }

    private void launchGoogleIdFallback(Activity activity, CredentialManager credentialManager, String webClientId, PluginCall call) {
        GetGoogleIdOption googleIdOption = new GetGoogleIdOption.Builder()
                .setFilterByAuthorizedAccounts(false)
                .setAutoSelectEnabled(false)
                .setServerClientId(webClientId)
                .build();

        GetCredentialRequest fallbackRequest = new GetCredentialRequest.Builder()
                .addCredentialOption(googleIdOption)
                .build();

        credentialManager.getCredentialAsync(
                activity,
                fallbackRequest,
                new CancellationSignal(),
                ContextCompat.getMainExecutor(activity),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(@NonNull GetCredentialResponse result) {
                        handleCredentialResult(call, result);
                    }

                    @Override
                    public void onError(@NonNull GetCredentialException e) {
                        rejectWithDiagnostic(call, activity, e);
                    }
                }
        );
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            call.reject("Android Activity is unavailable for Google Sign-In.");
            return;
        }

        String webClientId = resolveWebClientId(call);
        if (webClientId.isEmpty()) {
            call.reject("Google Sign-In is not configured for this APK yet. Add google-services.json in android/app/ (or google_web_client_id in strings.xml), or sign in using Email & Password.");
            return;
        }

        // Use explicit Sign-In with Google button flow first to avoid One-Tap cooldown cancellations
        GetSignInWithGoogleOption signInWithGoogleOption = new GetSignInWithGoogleOption.Builder(webClientId)
                .build();

        GetCredentialRequest request = new GetCredentialRequest.Builder()
                .addCredentialOption(signInWithGoogleOption)
                .build();

        CredentialManager credentialManager = CredentialManager.create(activity);
        activity.runOnUiThread(() -> credentialManager.getCredentialAsync(
                activity,
                request,
                new CancellationSignal(),
                ContextCompat.getMainExecutor(activity),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(@NonNull GetCredentialResponse result) {
                        handleCredentialResult(call, result);
                    }

                    @Override
                    public void onError(@NonNull GetCredentialException e) {
                        if (e instanceof GetCredentialCancellationException) {
                            rejectWithDiagnostic(call, activity, e);
                            return;
                        }
                        if (e instanceof NoCredentialException) {
                            launchGoogleIdFallback(activity, credentialManager, webClientId, call);
                            return;
                        }
                        rejectWithDiagnostic(call, activity, e);
                    }
                }
        ));
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        Context context = getContext();
        CredentialManager credentialManager = CredentialManager.create(context);
        credentialManager.clearCredentialStateAsync(
                new ClearCredentialStateRequest(),
                new CancellationSignal(),
                ContextCompat.getMainExecutor(context),
                new CredentialManagerCallback<Void, ClearCredentialException>() {
                    @Override
                    public void onResult(Void result) {
                        call.resolve();
                    }

                    @Override
                    public void onError(@NonNull ClearCredentialException e) {
                        // Resolve cleanly even if credential cache was empty
                        call.resolve();
                    }
                }
        );
    }
}
