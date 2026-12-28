import { render } from "preact";
import { registerSW } from "virtual:pwa-register";
import "./styles/tokens.css";
import "./styles/app.css";
import { App } from "./App";

registerSW({ immediate: true });

const root = document.getElementById("app");
if (root) {
  render(<App />, root);
}
