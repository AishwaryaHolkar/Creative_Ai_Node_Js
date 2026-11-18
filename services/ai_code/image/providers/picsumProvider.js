export async function search(keyword) {
  return {
    provider: "picsum",
    success: true,
    imageUrl:
      `https://picsum.photos/seed/${encodeURIComponent(
        keyword
      )}/1200/800`,
    thumbnailUrl:
      `https://picsum.photos/seed/${encodeURIComponent(
        keyword
      )}/400/300`,
  };
}