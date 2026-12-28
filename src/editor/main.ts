import { connect } from "@bakingcore/sdk";
import { mount } from "svelte";
import App from "./App.svelte";
import InGame from "./InGame.svelte";
import { language } from "./language.ts";
import "./style.css";

document.documentElement.lang = language;
const target = document.body;
const baking = await connect();
/** Given by the window above the game, when the player wants to move things. */
const query = new URLSearchParams(location.search);
const scene = query.has("inGame") ? query.get("variant") : null;
if (scene) {
  document.documentElement.classList.add("in-game");
  mount(InGame, { target, props: { baking, scene } });
} else {
  mount(App, { target, props: { baking } });
}
