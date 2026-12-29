import { useState } from "react";
import { Keyboard } from "react-native";
import { go } from "./router";
import { c } from "./theme";
import { Field, Icon, Round } from "./ui";

export default function CitySearch({ autoFocus, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  const [city, setCity] = useState("");
  const search = () => {
    if (!city.trim()) return;
    Keyboard.dismiss();
    onDone?.();
    go(`/city/${encodeURIComponent(city.trim())}`);
  };
  return <Field label="City" placeholder="Name any city" autoFocus={autoFocus} value={city} onChangeText={setCity} onSubmitEditing={search} returnKeyType="search" autoCorrect={false} left={<Icon name="search" />} right={<Round icon="send" label="Explore" onPress={search} style={{ backgroundColor: c.lime }} />} />;
}
