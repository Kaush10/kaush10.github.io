import * as THREE from "three";
import games from "@/content/games.json";
import { sleeve } from "./music";

function paper(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const sheet = document.createElement("canvas");
  sheet.width = width;
  sheet.height = height;
  const ctx = sheet.getContext("2d");
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(sheet);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function cover(game: (typeof games)[number]) {
  return paper(384, 600, (ctx) => {
    ctx.fillStyle = "#202221";
    ctx.fillRect(0, 0, 384, 600);
    ctx.fillStyle = game.ink;
    ctx.fillRect(0, 0, 384, 65);
    ctx.fillStyle = "#252525";
    ctx.font = "bold 26px monospace";
    ctx.fillText(game.platform || "COURTYARD", 22, 42);
    ctx.save();
    ctx.translate(192, 290);
    ctx.rotate(-0.31);
    ctx.fillStyle = game.ink;
    for (let i = 0; i < 14; i++) {
      ctx.fillRect(-290, -150 + i * 22, 580, 4 + i);
    }
    ctx.fillStyle = "#212121";
    ctx.beginPath();
    ctx.arc(0, 0, 115, 0, 2 * Math.PI);
    ctx.fill();
    ctx.font = "italic 1000 134px Arial";
    ctx.textAlign = "center";
    ctx.fillStyle = "#fffaf0";
    ctx.fillText(game.mark, 0, 47, 300);
    ctx.restore();
    ctx.font = "bold 30px Arial";
    ctx.fillStyle = "#fffaf0";
    ctx.fillText(game.title || "Open slot", 24, 522, 338);
  });
}

function sketch() {
  return paper(1024, 680, (ctx) => {
    ctx.fillStyle = "#f5dfb7";
    ctx.fillRect(0, 0, 1024, 680);
    ctx.strokeStyle = "#dcc59e";
    for (let y = 30; y < 680; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
    }
    ctx.fillStyle = "#463e35";
    ctx.font = "italic 72px Georgia";
    ctx.fillText("Field notes", 57, 155);
    ctx.font = "24px monospace";
    ctx.fillText("KAUSH RAJESH    /    01", 61, 213);
    ctx.strokeStyle = "#474d41";
    ctx.lineWidth = 4;
    for (const [x, y] of [
      [62, 295],
      [555, 97],
      [765, 183],
    ]) {
      ctx.strokeRect(x, y, 162, 309);
      ctx.fillStyle = "#b8b58d";
      ctx.fillRect(x + 14, y + 63, 134, 96);
      for (let i = 0; i < 5; i++) ctx.fillRect(x + 14, y + 180 + 19 * i, i % 2 ? 118 : 85, 6);
      ctx.fillStyle = "#c8653d";
      ctx.fillRect(x + 14, y + 19, 85, 20);
    }
    ctx.fillStyle = "#a69675";
    ctx.fillRect(510, 0, 5, 680);
  });
}

export function addPrints(scene: THREE.Scene, art: THREE.Texture, refresh: () => void) {
  function print(
    name: string,
    geometry: THREE.BufferGeometry,
    map: THREE.Texture,
    x: number,
    y: number,
    z: number,
  ) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map }));
    mesh.position.set(x, y, z);
    mesh.name = name;
    scene.add(mesh);
    return mesh;
  }
  games.forEach((game, i) => {
    print("Games", new THREE.PlaneGeometry(0.258, 0.409), cover(game), -1.77 + 0.29 * i, 1.11, 0.041);
  });
  print("Desk", new THREE.PlaneGeometry(1.034, 0.689), sketch(), 0.97, 0.911, 0.09).rotation.x = -Math.PI / 2;
  const jacket = print("Turntable", new THREE.PlaneGeometry(0.666, 0.666), art, -0.621, 1.14, -0.432);
  const label = print("Turntable", new THREE.CircleGeometry(0.114, 64), art, -0.49, 1.062, 0.08);
  label.rotation.x = -Math.PI / 2;
  const loader = new THREE.TextureLoader();
  let latest = sleeve;
  let applied: string | null = sleeve;
  let pending: string | null = null;
  let disposed = false;
  function update(texture: THREE.Texture) {
    const previous = label.material.map;
    jacket.material.map = label.material.map = texture;
    jacket.material.needsUpdate = true;
    label.material.needsUpdate = true;
    if (previous !== art && previous !== texture) previous?.dispose();
  }
  return {
    label,
    artwork(url: string) {
      if (disposed) return;
      if (url === latest && (applied === url || pending === url)) return;
      latest = url;
      pending = null;
      update(art);
      applied = sleeve;
      if (url === sleeve) return;
      pending = url;
      loader.load(
        url,
        (texture) => {
          if (disposed || url !== latest) {
            texture.dispose();
            return;
          }
          pending = null;
          texture.colorSpace = THREE.SRGBColorSpace;
          update(texture);
          applied = url;
          refresh();
        },
        undefined,
        () => {
          if (disposed || url !== latest) return;
          pending = null;
          update(art);
          applied = sleeve;
          refresh();
        },
      );
    },
    dispose() {
      disposed = true;
      pending = null;
      applied = sleeve;
      update(art);
    },
  };
}
