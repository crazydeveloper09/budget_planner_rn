import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as FileSystem from "expo-file-system/legacy";
import * as SplashScreen from "expo-splash-screen";
import { backupDatabaseAsync, openDatabaseAsync } from "expo-sqlite";

const databaseName = "budget_planner.db";
const exportName = "budget-planner-odzysk";

async function exportDatabase() {
  if (!FileSystem.documentDirectory || !FileSystem.cacheDirectory) {
    throw new Error("Pamięć lokalna jest niedostępna.");
  }
  // Open a copy so SQLite can replay its WAL without touching the installed database.
  const original = `${FileSystem.documentDirectory}SQLite/${databaseName}`;
  if (!(await FileSystem.getInfoAsync(original)).exists) {
    throw new Error("W tej instalacji nie znaleziono lokalnej bazy Budget Plannera.");
  }
  const saf = FileSystem.StorageAccessFramework;
  const permission = await saf.requestDirectoryPermissionsAsync();
  if (!permission.granted) return null;

  const temporary = `${FileSystem.cacheDirectory}budget-recovery-${Date.now()}/`;
  try {
    await FileSystem.makeDirectoryAsync(temporary);
    await FileSystem.copyAsync({ from: original, to: temporary + databaseName });
    const wal = original + "-wal";
    if ((await FileSystem.getInfoAsync(wal)).exists) {
      await FileSystem.copyAsync({ from: wal, to: temporary + databaseName + "-wal" });
    }
    const source = await openDatabaseAsync(databaseName, { useNewConnection: true }, temporary);
    const exportFile = exportName + ".db";
    try {
      const destination = await openDatabaseAsync(exportFile, { useNewConnection: true }, temporary);
      try {
        await backupDatabaseAsync({ sourceDatabase: source, destDatabase: destination });
        await destination.execAsync("PRAGMA journal_mode = DELETE;");
      } finally {
        await destination.closeAsync();
      }
    } finally {
      await source.closeAsync();
    }
    const contents = await FileSystem.readAsStringAsync(temporary + exportFile, { encoding: FileSystem.EncodingType.Base64 });
    const file = await saf.createFileAsync(permission.directoryUri, exportFile, "application/octet-stream");
    try {
      await saf.writeAsStringAsync(file, contents, { encoding: FileSystem.EncodingType.Base64 });
    } catch (error) {
      await saf.deleteAsync(file, { idempotent: true }).catch(() => undefined);
      throw error;
    }
    return exportFile;
  } finally {
    await FileSystem.deleteAsync(temporary, { idempotent: true }).catch(() => undefined);
  }
}

export default function RecoveryScreen() {
  const exporting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  useEffect(() => { void SplashScreen.hideAsync().catch(() => undefined); }, []);

  const onExport = async () => {
    if (exporting.current) return;
    exporting.current = true;
    setBusy(true);
    setFeedback("");
    try {
      const file = await exportDatabase();
      if (file) setFeedback(`Zapisano ${file} w wybranym folderze.`);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Nie udało się zapisać kopii bazy.");
    } finally {
      exporting.current = false;
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>Odzyskiwanie danych</Text>
        <Text style={styles.body}>Zapisz kopię lokalnej bazy Budget Plannera. Eksport działa bez połączenia z chmurą.</Text>
        <Text style={styles.body}>Wybierz lokalny folder. Plik zawiera prywatne dane budżetu.</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy, disabled: busy }}
          disabled={busy}
          onPress={() => void onExport()}
          style={[styles.button, busy && styles.disabled]}
        >
          <Text style={styles.buttonText}>{busy ? "Zapisywanie…" : "Eksportuj bazę SQLite"}</Text>
        </Pressable>
        {feedback ? <Text accessibilityLiveRegion="polite" style={styles.body}>{feedback}</Text> : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#faf7fb" },
  content: { flex: 1, justifyContent: "center", padding: 24, gap: 16 },
  title: { fontSize: 28, fontWeight: "700", color: "#25152b" },
  body: { fontSize: 16, lineHeight: 24, color: "#49384f" },
  button: { alignItems: "center", padding: 15, borderRadius: 10, backgroundColor: "#702963" },
  disabled: { opacity: 0.6 },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
