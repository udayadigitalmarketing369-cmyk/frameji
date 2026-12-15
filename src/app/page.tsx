import MobileContainer from "@/components/MobileContainer";
import Header from "@/components/Header";
import Title from "@/components/Title";
import SearchBar from "@/components/SearchBar";
import Banner from "@/components/Banner";
import CategorySlider from "@/components/CategorySlider";
import ProductGrid from "@/components/ProductGrid";
import BottomNav from "@/components/BottomNav";
import { getProducts, getCategories } from "@/services/saleor";
import { getTenantBanner } from "@/services/branding";
import styles from "./page.module.css";

export default async function Home() {
  const [products, categories, banner] = await Promise.all([
    getProducts(12),
    getCategories(20),
    getTenantBanner(),
  ]);

  return (
    <MobileContainer>
      <Header />
      <main className={styles.mainContent}>
        {/* Top Split Section for Desktop, normal flow for Mobile/Tablet */}
        <div className={styles.topSection}>
          <div className={styles.heroLeft}>
            <Title />
            <SearchBar />
            <div className={styles.desktopCategories}>
              <CategorySlider categories={categories} />
            </div>
          </div>
          <div className={styles.heroRight}>
            <Banner banner={banner} />
          </div>
        </div>
        
        {/* Horizontal Category Slider for Mobile/Tablet flow */}
        <div className={styles.mobileCategories}>
          <CategorySlider categories={categories} />
        </div>

        {/* Responsive Product Grid */}
        <ProductGrid products={products} />
      </main>
      <BottomNav />
    </MobileContainer>
  );
}
