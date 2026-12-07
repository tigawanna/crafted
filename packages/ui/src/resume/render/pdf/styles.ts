/* Shared PDF styles and accent colours. */
import { StyleSheet } from "@react-pdf/renderer";

export const ACCENT_COLOR = "#c0392b";
export const MODERN_COLOR = "#2980b9";

export const base = StyleSheet.create({
  page: { padding: 36, fontSize: 10, fontFamily: "Helvetica" },
  name: { fontSize: 18, marginBottom: 4 },
  headline: { fontSize: 11, marginBottom: 6, color: "#333" },
  contact: { fontSize: 9, marginBottom: 8, color: "#555" },
  h2: {
    fontSize: 12,
    marginTop: 10,
    marginBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#ccc",
  },
  h3: { fontSize: 10, marginTop: 6, marginBottom: 2 },
  body: { fontSize: 9, lineHeight: 1.4, marginBottom: 4 },
  bullet: { fontSize: 9, marginLeft: 8, marginBottom: 2 },
  linkRow: { flexDirection: "row", flexWrap: "wrap", marginBottom: 4 },
  link: { fontSize: 9, color: "#2563eb", marginRight: 8 },
  skillLine: { fontSize: 9, lineHeight: 1.4, color: "#333" },
});
