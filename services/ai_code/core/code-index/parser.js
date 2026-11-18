import Parser from "tree-sitter";
import JavaScript from "tree-sitter-javascript";

const parser = new Parser();

parser.setLanguage(JavaScript);

export function parseJavaScript(source) {
  return parser.parse(source);
}