import dotenv from "dotenv";
dotenv.config();

export function assetUrl(assetPath) {
  return `${process.env.BASE_URL.replace(/\/+$/, "")}/${assetPath.replace(/^\/+/, "")}`;
}