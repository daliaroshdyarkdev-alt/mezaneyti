package app.mezaneyti;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** Lends single files (a camera shot, an export) to other apps. Only files in cache/files, and only with a one-time grant. */
public class Files extends ContentProvider {
    static File file(Context c, String name) {
        File dir = new File(c.getCacheDir(), "files");
        dir.mkdirs();
        return new File(dir, name);
    }

    static Uri uri(String name) { return Uri.parse("content://app.mezaneyti.files/" + Uri.encode(name)); }

    private File of(Uri u) {
        String n = u.getLastPathSegment();
        return n == null || !n.matches("[A-Za-z0-9_-][A-Za-z0-9._-]*") ? null : file(getContext(), n);
    }

    @Override public boolean onCreate() { return true; }

    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        File f = of(u);
        if (f == null) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.parseMode(mode));
    }

    @Override public String getType(Uri u) {
        String n = String.valueOf(u.getLastPathSegment());
        return n.endsWith(".jpg") ? "image/jpeg" : n.endsWith(".csv") ? "text/csv" : n.endsWith(".json") ? "application/json" : "application/octet-stream";
    }

    @Override public Cursor query(Uri u, String[] columns, String s, String[] a, String o) {
        File f = of(u);
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        if (f != null && f.exists()) c.addRow(new Object[]{f.getName(), f.length()});
        return c;
    }

    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
