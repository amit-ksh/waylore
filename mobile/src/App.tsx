import { Gabarito_500Medium, Gabarito_600SemiBold, Gabarito_700Bold, Gabarito_800ExtraBold } from "@expo-google-fonts/gabarito";
import { ConvexQueryClient } from "@convex-dev/react-query";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConvexReactClient } from "convex/react";
import { useFonts } from "expo-font";
import * as Linking from "expo-linking";
import * as SplashScreen from "expo-splash-screen";
import { Component, useEffect, useState, type ReactNode } from "react";
import { StatusBar, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import City from "./City";
import { Dock } from "./Dock";
import { GuideProvider } from "./Guide";
import Home from "./Home";
import Join from "./Join";
import { Later } from "./Later";
import Me from "./Me";
import { loadKept } from "./offline";
import { go, useAddress, useBackButton } from "./router";
import { Backend, SessionProvider } from "./session";
import { c } from "./theme";
import Trip from "./Trip";
import Trips from "./Trips";
import { Btn, H1, Says, ToastProvider, useToast } from "./ui";
import { Beacon } from "./world/crew";
import { followIfAllowed } from "./world/location";
import WorldMap from "./world/WorldMap";

void SplashScreen.preventAutoHideAsync();
const convex = new ConvexReactClient(process.env.EXPO_PUBLIC_CONVEX_URL ?? "http://127.0.0.1:3210", { unsavedChangesWarning: false });
const bridge = new ConvexQueryClient(convex);
const client = new QueryClient({ defaultOptions: { queries: { queryKeyHashFn: bridge.hashFn(), queryFn: bridge.queryFn() } }, mutationCache: new MutationCache() });
bridge.connect(client);
const kept = loadKept().catch(() => {});

export default function App() {
  const [fonts, fontProblem] = useFonts({ Gabarito_500Medium, Gabarito_600SemiBold, Gabarito_700Bold, Gabarito_800ExtraBold });
  const [ready, setReady] = useState(false);
  useEffect(() => void kept.then(() => setReady(true)), []);
  const go = ready && (fonts || Boolean(fontProblem));
  useEffect(() => {
    if (go) void SplashScreen.hideAsync();
  }, [go]);
  if (!go) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.lime }}>
      <SafeAreaProvider>
        <StatusBar barStyle="dark-content" />
        <Backend client={convex}>
          <QueryClientProvider client={client}><Safety><ToastProvider><Signed /></ToastProvider></Safety></QueryClientProvider>
        </Backend>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
function Signed() {
  const toast = useToast();
  return <SessionProvider onProblem={(text) => toast({ text })}><GuideProvider><Screens /></GuideProvider></SessionProvider>;
}

function Screens() {
  const { path, query } = useAddress();
  const [, page = "", id = ""] = path.split("/");
  useBackButton();
  useEffect(() => {
    void followIfAllowed();
    // Only invites can open the app from outside. Sign-in comes back by its own way.
    const open = (link: string | null) => {
      const code = /^app\.waylore:\/\/(?:app\/)?join\/([a-z0-9]+)$/.exec(link ?? "")?.[1];
      if (code) go(`/join/${code}`);
    };
    void Linking.getInitialURL().then(open);
    const sub = Linking.addEventListener("url", ({ url }) => open(url));
    return () => sub.remove();
  }, []);
  return (
    <View style={{ flex: 1 }}>
      <WorldMap />
      {page === "city" ? <City key={id} name={decodeURIComponent(id)} /> : page === "trip" ? <Trip key={id} tripId={id} tab={query.tab ?? ""} going={query.go ?? ""} /> : page === "join" ? <Join code={id} /> : page === "trips" ? <Trips /> : page === "me" ? <Me /> : <Home />}
      <Beacon />
      <Later />
      {!(page === "trip" && query.go) && <Dock page={page} />}
    </View>
  );
}

class Safety extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  componentDidCatch(e: Error) {
    console.error("WAYLORE", e.message, e.stack?.slice(0, 600));
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 18, backgroundColor: "#fff" }}>
        <H1>Something broke</H1>
        <Says pose="oops" text="Your quests are safe. Let's try that again." />
        <Btn label="Start again" onPress={() => { go("/"); this.setState({ broken: false }); }} />
      </View>
    );
  }
}
