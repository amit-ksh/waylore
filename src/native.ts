import { isNative } from "./offline";

/** Where the phone's browser sends people back to after signing in, and the start of invite links opened by the app. */
export const APP_LINK = "app.waylore://auth";
/** The website, for links that others open. Set VITE_APP_URL when building the phone apps. */
export const siteUrl = () => (isNative() ? ((import.meta.env.VITE_APP_URL as string | undefined) ?? "app.waylore://app") : location.origin);

/** Only these places can be opened from outside the app. */
export function insidePath(link: string): string | null {
  try {
    const url = new URL(link);
    if (url.pathname === "/callback" && (url.searchParams.has("code") || url.searchParams.has("error"))) return `/callback${url.search}`;
    return /^\/join\/[a-z0-9]+$/.test(url.pathname) ? url.pathname : null;
  } catch {
    return null;
  }
}

/** Connects the phone's own back button and links. Does nothing in a browser. */
export async function startNative() {
  if (!isNative()) return;
  document.documentElement.classList.add("native");
  const [{ App }, { Browser }] = await Promise.all([import("@capacitor/app"), import("@capacitor/browser")]);
  const open = (link: string) => {
    const path = insidePath(link);
    if (!path) return;
    void Browser.close().catch(() => {});
    location.replace(path);
  };
  await App.addListener("appUrlOpen", ({ url }) => open(url));
  // The link that started the app, handled once: a reload must not use it again.
  const launch = (await App.getLaunchUrl())?.url;
  if (launch && sessionStorage.getItem("waylore-launch") !== launch) {
    sessionStorage.setItem("waylore-launch", launch);
    open(launch);
  }
  await App.addListener("backButton", ({ canGoBack }) => {
    const dialog = document.querySelector<HTMLDialogElement>("dialog[open]");
    if (dialog) dialog.close();
    else if (canGoBack && location.pathname !== "/") history.back();
    else void App.exitApp();
  });
}

/** Opens a page in the phone's browser, where saved passwords and passkeys work. */
export const openOutside = async (url: string) => (await import("@capacitor/browser")).Browser.open({ url });

/** Hands a picture to the phone's share panel. */
export async function sharePicture(file: File, title: string) {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import("@capacitor/filesystem"), import("@capacitor/share")]);
  const data = await new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result).split(",")[1]);
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(file);
  });
  const { uri } = await Filesystem.writeFile({ path: file.name, data, directory: Directory.Cache });
  await Share.share({ title, files: [uri] });
}
export const shareLink = async (data: ShareData) => (await import("@capacitor/share")).Share.share({ title: data.title, text: data.text, url: data.url });
