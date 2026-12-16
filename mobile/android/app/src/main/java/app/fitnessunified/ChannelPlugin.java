package app.fitnessunified;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Which build this is: "sideload" (the APK from GitHub and opengym.ch, which updates itself) or
 * "play" (Google Play, which updates it). The page asks once (lib/channel.js) and shows the
 * updater only in the first.
 *
 * Since v2.14 the three tiers are three separate apps with an applicationId, a label and a URL
 * scheme each, so the page also needs the tier and the scheme: anything that builds a link back
 * into the app (a sign-in return, a shared start link) has to name this app and not another tier
 * (lib/app-scheme.js). APP_SCHEME is the same value the manifest answers.
 */
@CapacitorPlugin(name = "Channel")
public class ChannelPlugin extends Plugin {

    @PluginMethod
    public void get(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("channel", BuildConfig.CHANNEL);
        // false only in a Play build made with -PplayWithoutBackgroundLocation: no gym reminder.
        ret.put("backgroundLocation", BuildConfig.BACKGROUND_LOCATION);
        // v2.14: which tier this is, and the URL scheme it answers (app/build.gradle).
        ret.put("tier", BuildConfig.TIER);
        ret.put("appScheme", BuildConfig.APP_SCHEME);
        call.resolve(ret);
    }
}
