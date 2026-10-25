/**
 * ============================================================================
 * Product Card Hover Animation Styles Configuration
 * ============================================================================
 *
 * Supported hover animation styles:
 *   1. "slide-vertical"   - Slides the product image vertically on hover
 *   2. "slide-horizontal" - Slides the product image horizontally on hover
 *   3. "enlarge-card"     - Smoothly enlarges/scales the entire card on hover
 *   4. "nil"              - Disables hover animation (completely static)
 */

export type ProductCardHoverStyle = | "slide-vertical" | "slide-horizontal" | "enlarge-card"| "nil";

/**
 * 🎯 SELECT ACTIVE HOVER ANIMATION STYLE HERE:
 * Options: "slide-vertical" | "slide-horizontal" | "enlarge-card" | "nil"
 */

export const ACTIVE_PRODUCT_CARD_HOVER_STYLE: ProductCardHoverStyle = "slide-vertical";

/**
 * Available options helper map
 */
export const PRODUCT_CARD_HOVER_STYLES = {
  SLIDE_VERTICAL: "slide-vertical",
  SLIDE_HORIZONTAL: "slide-horizontal",
  ENLARGE_CARD: "enlarge-card",
  NIL: "nil",
} as const;

/**
 * Normalizes input string to a valid ProductCardHoverStyle
 */
export function normalizeProductCardHoverStyle(
  style?: string | null
): ProductCardHoverStyle {
  if (!style) return ACTIVE_PRODUCT_CARD_HOVER_STYLE;
  const s = style.toLowerCase().trim().replace(/[-_\s]/g, "");
  if (s === "slidevertical" || s === "vertical") return "slide-vertical";
  if (s === "slidehorizontal" || s === "horizontal") return "slide-horizontal";
  if (s === "enlargecard" || s === "enlarge" || s === "zoom") return "enlarge-card";
  if (s === "nil" || s === "none" || s === "null" || s === "static" || s === "off") return "nil";
  return ACTIVE_PRODUCT_CARD_HOVER_STYLE;
}

/**
 * Maps ProductCardHoverStyle to CSS module class name
 */
export function getProductCardHoverClass(
  style: ProductCardHoverStyle = ACTIVE_PRODUCT_CARD_HOVER_STYLE
): string {
  switch (style) {
    case "slide-vertical":
      return "hoverSlideVertical";
    case "slide-horizontal":
      return "hoverSlideHorizontal";
    case "enlarge-card":
      return "hoverEnlargeCard";
    case "nil":
      return "hoverNil";
    default:
      return "hoverSlideVertical";
  }
}
