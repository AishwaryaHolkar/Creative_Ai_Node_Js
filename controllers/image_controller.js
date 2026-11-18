import {
  getImageByKeyword
} from "../services/ai_code/image/imageProviderService.js";

export async function searchImage(
  req,
  res
) {

  try {

    const keyword =
      req.query.keyword;

    if (!keyword) {

      return res.status(400).json({
        success: false,
        message: "keyword is required"
      });

    }

    const image =
      await getImageByKeyword(
        keyword
      );

    return res.json({
      success: true,
      data: image
    });

  } catch (err) {

    console.error(err);

    return res.status(500).json({
      success: false,
      message:
        "Image search failed"
    });

  }
}