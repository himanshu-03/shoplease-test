package com.himanshu.shoplease;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;

@CapacitorPlugin(name = "NativeFileExport")
public class NativeFileExportPlugin extends Plugin {

    private static String sanitizeFilename(String raw) {
        if (raw == null) return "ShopLease_Export.pdf";
        String cleaned = raw.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1F]", "_").trim();
        if (cleaned.isEmpty() || ".".equals(cleaned) || "..".equals(cleaned)) {
            return "ShopLease_Export.pdf";
        }
        return cleaned;
    }

    private static byte[] decodeBase64Payload(String raw) {
        if (raw == null) return new byte[0];
        String payload = raw;
        int commaIdx = payload.indexOf(',');
        if (commaIdx >= 0 && payload.startsWith("data:")) {
            payload = payload.substring(commaIdx + 1);
        }
        return Base64.decode(payload, Base64.DEFAULT);
    }

    private File writeCacheExportFile(String filename, byte[] bytes) throws IOException {
        File exportDir = new File(getContext().getCacheDir(), "exports");
        if (!exportDir.exists() && !exportDir.mkdirs()) {
            throw new IOException("Unable to create cache export directory");
        }
        File outFile = new File(exportDir, filename);
        try (FileOutputStream fos = new FileOutputStream(outFile, false)) {
            fos.write(bytes);
            fos.flush();
        }
        return outFile;
    }

    private String saveBytesToDownloadsFolder(String filename, String mimeType, byte[] bytes) throws IOException {
        Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = context.getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, filename);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType != null && !mimeType.isEmpty() ? mimeType : "application/octet-stream");
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + File.separator + "ShopLease");
            values.put(MediaStore.MediaColumns.IS_PENDING, 1);

            Uri itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (itemUri == null) {
                throw new IOException("Could not create Downloads entry for " + filename);
            }
            try (OutputStream os = resolver.openOutputStream(itemUri)) {
                if (os == null) {
                    throw new IOException("Could not open Downloads stream for " + filename);
                }
                os.write(bytes);
                os.flush();
            } catch (IOException ex) {
                resolver.delete(itemUri, null, null);
                throw ex;
            }
            ContentValues finished = new ContentValues();
            finished.put(MediaStore.MediaColumns.IS_PENDING, 0);
            resolver.update(itemUri, finished, null, null);
            return "Downloads/ShopLease/" + filename;
        }

        // Android 8 / 9 fallback: try public Downloads/ShopLease if writable, otherwise app-scoped Downloads
        File targetDir = null;
        File publicDownloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        if (publicDownloads != null) {
            File candidate = new File(publicDownloads, "ShopLease");
            if ((candidate.exists() || candidate.mkdirs()) && candidate.canWrite()) {
                targetDir = candidate;
            }
        }
        if (targetDir == null) {
            File appDownloads = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (appDownloads == null) {
                appDownloads = new File(context.getFilesDir(), "Downloads");
            }
            if (!appDownloads.exists() && !appDownloads.mkdirs()) {
                throw new IOException("Unable to create Downloads directory");
            }
            targetDir = appDownloads;
        }
        File outFile = new File(targetDir, filename);
        try (FileOutputStream fos = new FileOutputStream(outFile, false)) {
            fos.write(bytes);
            fos.flush();
        }
        return outFile.getAbsolutePath();
    }

    private void launchAndroidShareChooser(String title, ArrayList<Uri> uris, ArrayList<String> mimeTypes, ArrayList<String> names) {
        if (uris.isEmpty()) return;
        Context context = getContext();
        Intent shareIntent;
        if (uris.size() == 1) {
            shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType(mimeTypes.get(0));
            shareIntent.putExtra(Intent.EXTRA_STREAM, uris.get(0));
            shareIntent.setClipData(ClipData.newRawUri(names.get(0), uris.get(0)));
        } else {
            String commonMime = "application/pdf";
            String firstMime = mimeTypes.get(0);
            for (String m : mimeTypes) {
                if (!firstMime.equals(m)) {
                    commonMime = "*/*";
                    break;
                }
                commonMime = firstMime;
            }
            shareIntent = new Intent(Intent.ACTION_SEND_MULTIPLE);
            shareIntent.setType(commonMime);
            shareIntent.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
            ClipData clip = ClipData.newRawUri(names.get(0), uris.get(0));
            for (int i = 1; i < uris.size(); i++) {
                clip.addItem(new ClipData.Item(uris.get(i)));
            }
            shareIntent.setClipData(clip);
        }

        if (title != null && !title.isEmpty()) {
            shareIntent.putExtra(Intent.EXTRA_SUBJECT, title);
        }
        shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

        Intent chooser = Intent.createChooser(shareIntent, title != null && !title.isEmpty() ? title : "Share via");
        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if (getActivity() != null) {
            getActivity().startActivity(chooser);
        } else {
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(chooser);
        }
    }

    @PluginMethod
    public void saveToDownloads(PluginCall call) {
        JSArray files = call.getArray("files");
        if (files == null || files.length() == 0) {
            call.reject("No files provided to save.");
            return;
        }
        boolean shareAfterSave = Boolean.TRUE.equals(call.getBoolean("shareAfterSave", false));
        String shareTitle = call.getString("title", "ShopLease Export");

        try {
            ArrayList<String> savedNames = new ArrayList<>();
            ArrayList<Uri> shareUris = new ArrayList<>();
            ArrayList<String> shareMimes = new ArrayList<>();
            String authority = getContext().getPackageName() + ".fileprovider";

            for (int i = 0; i < files.length(); i++) {
                JSONObject item = files.getJSONObject(i);
                String safeName = sanitizeFilename(item.optString("filename", "ShopLease_Export_" + (i + 1) + ".pdf"));
                String mimeType = item.optString("mimeType", "application/pdf");
                byte[] bytes = decodeBase64Payload(item.optString("base64", ""));
                if (bytes.length == 0) {
                    continue;
                }
                saveBytesToDownloadsFolder(safeName, mimeType, bytes);
                savedNames.add(safeName);

                if (shareAfterSave) {
                    File cached = writeCacheExportFile(safeName, bytes);
                    Uri uri = FileProvider.getUriForFile(getContext(), authority, cached);
                    shareUris.add(uri);
                    shareMimes.add(mimeType);
                }
            }

            if (savedNames.isEmpty()) {
                call.reject("Export payload was empty.");
                return;
            }

            final String toastMsg = savedNames.size() == 1
                    ? "Saved " + savedNames.get(0) + " to Downloads/ShopLease"
                    : "Saved " + savedNames.size() + " files to Downloads/ShopLease";

            if (getActivity() != null) {
                getActivity().runOnUiThread(() -> {
                    Toast.makeText(getContext(), toastMsg, Toast.LENGTH_LONG).show();
                    if (shareAfterSave && !shareUris.isEmpty()) {
                        launchAndroidShareChooser(shareTitle, shareUris, shareMimes, savedNames);
                    }
                });
            }

            JSObject ret = new JSObject();
            ret.put("savedCount", savedNames.size());
            ret.put("location", "Downloads/ShopLease");
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Failed to save file on Android: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void shareFiles(PluginCall call) {
        JSArray files = call.getArray("files");
        if (files == null || files.length() == 0) {
            call.reject("No files provided to share.");
            return;
        }
        String title = call.getString("title", "ShopLease Document");
        boolean alsoSaveToDownloads = Boolean.TRUE.equals(call.getBoolean("alsoSaveToDownloads", true));

        try {
            ArrayList<Uri> uris = new ArrayList<>();
            ArrayList<String> mimes = new ArrayList<>();
            ArrayList<String> names = new ArrayList<>();
            String authority = getContext().getPackageName() + ".fileprovider";

            for (int i = 0; i < files.length(); i++) {
                JSONObject item = files.getJSONObject(i);
                String safeName = sanitizeFilename(item.optString("filename", "ShopLease_Export_" + (i + 1) + ".pdf"));
                String mimeType = item.optString("mimeType", "application/pdf");
                byte[] bytes = decodeBase64Payload(item.optString("base64", ""));
                if (bytes.length == 0) {
                    continue;
                }
                if (alsoSaveToDownloads) {
                    try {
                        saveBytesToDownloadsFolder(safeName, mimeType, bytes);
                    } catch (Exception ignored) {
                        // Still allow sharing via FileProvider even if Downloads write fails
                    }
                }
                File cached = writeCacheExportFile(safeName, bytes);
                Uri uri = FileProvider.getUriForFile(getContext(), authority, cached);
                uris.add(uri);
                mimes.add(mimeType);
                names.add(safeName);
            }

            if (uris.isEmpty()) {
                call.reject("Export payload was empty.");
                return;
            }

            if (getActivity() != null) {
                getActivity().runOnUiThread(() -> launchAndroidShareChooser(title, uris, mimes, names));
            }

            JSObject ret = new JSObject();
            ret.put("sharedCount", uris.size());
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Failed to share file on Android: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void printPdf(PluginCall call) {
        String filename = sanitizeFilename(call.getString("filename", "ShopLease_Document.pdf"));
        String base64 = call.getString("base64", "");
        if (base64 == null || base64.isEmpty()) {
            call.reject("PDF payload is empty.");
            return;
        }
        if (getActivity() == null) {
            call.reject("Android Activity unavailable for printing.");
            return;
        }

        try {
            byte[] bytes = decodeBase64Payload(base64);
            final File pdfFile = writeCacheExportFile(filename, bytes);

            getActivity().runOnUiThread(() -> {
                PrintManager printManager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) {
                    Toast.makeText(getContext(), "Print service is unavailable on this device.", Toast.LENGTH_SHORT).show();
                    return;
                }
                PrintDocumentAdapter adapter = new PrintDocumentAdapter() {
                    @Override
                    public void onLayout(
                            PrintAttributes oldAttributes,
                            PrintAttributes newAttributes,
                            CancellationSignal cancellationSignal,
                            LayoutResultCallback callback,
                            Bundle extras
                    ) {
                        if (cancellationSignal.isCanceled()) {
                            callback.onLayoutCancelled();
                            return;
                        }
                        PrintDocumentInfo info = new PrintDocumentInfo.Builder(filename)
                                .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                                .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
                                .build();
                        callback.onLayoutFinished(info, true);
                    }

                    @Override
                    public void onWrite(
                            PageRange[] pages,
                            ParcelFileDescriptor destination,
                            CancellationSignal cancellationSignal,
                            WriteResultCallback callback
                    ) {
                        try (InputStream in = new FileInputStream(pdfFile);
                             OutputStream out = new FileOutputStream(destination.getFileDescriptor())) {
                            byte[] buf = new byte[8192];
                            int len;
                            while ((len = in.read(buf)) > 0) {
                                if (cancellationSignal.isCanceled()) {
                                    callback.onWriteCancelled();
                                    return;
                                }
                                out.write(buf, 0, len);
                            }
                            out.flush();
                            callback.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES});
                        } catch (Exception e) {
                            callback.onWriteFailed(e.getMessage());
                        }
                    }
                };
                PrintAttributes attrs = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .build();
                printManager.print(filename, adapter, attrs);
            });

            JSObject ret = new JSObject();
            ret.put("printed", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Failed to open Android Print dialog: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        String rawUrl = call.getString("url", "");
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            call.reject("URL is empty.");
            return;
        }
        String url = rawUrl.trim();
        if (!(url.startsWith("https://") || url.startsWith("http://") || url.startsWith("tel:") || url.startsWith("mailto:") || url.startsWith("whatsapp://"))) {
            call.reject("Unsupported external URL scheme.");
            return;
        }

        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (getActivity() != null) {
                getActivity().runOnUiThread(() -> {
                    try {
                        getActivity().startActivity(intent);
                        call.resolve();
                    } catch (Exception ex) {
                        call.reject("No app available to open link: " + ex.getMessage(), ex);
                    }
                });
            } else {
                getContext().startActivity(intent);
                call.resolve();
            }
        } catch (Exception ex) {
            call.reject("Unable to open external link: " + ex.getMessage(), ex);
        }
    }
}
