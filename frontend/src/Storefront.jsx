import { useEffect, useState } from 'react';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import HeroBanner from './components/HeroBanner';
import CategoryGrid from './components/CategoryGrid';
import ProductCard from './components/ProductCard';
import CartDrawer from './components/CartDrawer';
import AuthModal from './components/AuthModal';
import TrustFeatures from './components/TrustFeatures';
import AboutUs from './components/AboutUs';
import BrandBanner from './components/BrandBanner';
import Footer from './components/Footer';
import OfferCarousel from './components/OfferCarousel';
import { initialProducts, categoriesList } from './data/products';
import { apiRequest } from './data/api';
import { defaultSocialLinks } from './data/socialLinks';

export default function Storefront() {
  const [socialLinks, setSocialLinks] = useState(defaultSocialLinks);
  const [socialLinksNotice, setSocialLinksNotice] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cart, setCart] = useState([]);
  const [products, setProducts] = useState(initialProducts);
  const [offers, setOffers] = useState([]);
  const [offersNotice, setOffersNotice] = useState('');
  const [catalogNotice, setCatalogNotice] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentUser, setCurrentUser] = useState(() => {
    const savedUser = localStorage.getItem('habitat_user');
    return savedUser ? JSON.parse(savedUser) : null;
  });

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      try {
        const health = await apiRequest('/api/health');
        if (health.databaseConfigured && health.databaseConnected) {
          const databaseProducts = await apiRequest('/api/products');
          if (active) setProducts(databaseProducts);
        }
      } catch {
        if (active) setCatalogNotice('No se pudo conectar con el catálogo en el servidor; se muestran los productos de ejemplo.');
      }
    };
    loadCatalog();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest('/api/offers')
      .then(databaseOffers => { if (active) setOffers(databaseOffers); })
      .catch(error => {
        if (active) setOffersNotice(`No se pudieron cargar las ofertas: ${error.message}`);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest('/api/settings/social-links')
      .then(({ socialLinks: savedLinks }) => { if (active) setSocialLinks(savedLinks); })
      .catch(error => {
        if (active) setSocialLinksNotice(`No se pudieron cargar las redes sociales: ${error.message}`);
      });
    return () => { active = false; };
  }, []);

  const handleLogin = (user) => {
    setCurrentUser(user);
    localStorage.setItem('habitat_user', JSON.stringify(user));
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('habitat_user');
  };

  const addToCart = (product) => {
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item => item.id === product.id ? { ...item, qty: item.qty + 1 } : item);
      }
      return [...prev, { ...product, qty: 1 }];
    });
    setCartOpen(true);
  };

  const updateQty = (id, delta) => {
    setCart(prev => prev.map(item => {
      if (item.id === id) {
        const newQty = item.qty + delta;
        return newQty > 0 ? { ...item, qty: newQty } : null;
      }
      return item;
    }).filter(Boolean));
  };

  const totalItems = cart.reduce((acc, item) => acc + item.qty, 0);
  const filteredProducts = products.filter(product =>
    product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    product.category.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  return (
    <div className="min-h-screen bg-gray-50 text-gray-800 flex flex-col font-sans">
      <Header
        totalItems={totalItems}
        onOpenCart={() => setCartOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
        currentUser={currentUser}
        onLogout={handleLogout}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
      />
      {offersNotice && <p className="bg-amber-50 px-4 py-2 text-center text-xs text-amber-800" role="status">{offersNotice}</p>}
      {socialLinksNotice && <p className="bg-amber-50 px-4 py-2 text-center text-xs text-amber-800" role="status">{socialLinksNotice}</p>}
      <OfferCarousel offers={offers} />

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} onLogin={handleLogin} />

      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onUpdateQty={updateQty}
        currentUser={currentUser}
        onOpenAuth={() => {
          setCartOpen(false);
          setAuthOpen(true);
        }}
      />

      <div className="max-w-7xl mx-auto px-4 py-6 w-full flex-1 grid grid-cols-1 md:grid-cols-4 gap-6">
        <Sidebar
          categories={categoriesList}
          mobileMenuOpen={mobileMenuOpen}
          onSelectCategory={(category) => {
            setSearchTerm(category);
            setMobileMenuOpen(false);
          }}
        />

        <main className="md:col-span-3 space-y-8">
          {!searchTerm && (
            <>
              <HeroBanner />
              <div id="categorias" className="scroll-mt-28">
                <CategoryGrid products={products} onSelectCategory={(category) => setSearchTerm(category)} />
              </div>
            </>
          )}

          <div>
            {catalogNotice && <p className="mb-4 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3" role="status">{catalogNotice}</p>}
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl md:text-2xl font-bold text-[#3C3C3B]">
                {searchTerm ? `Resultados para: "${searchTerm}"` : 'Productos populares de temporada'}
              </h2>
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="text-xs text-[#F39453] hover:text-[#9A5739] underline font-bold cursor-pointer transition"
                >
                  Ver todos
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map(product => (
                <ProductCard key={product.id} product={product} onAddToCart={addToCart} />
              ))}
            </div>

            {filteredProducts.length === 0 && (
              <div className="text-center py-16 bg-white rounded-xl border border-gray-100">
                <p className="text-gray-500 font-medium">No se encontraron productos con ese criterio.</p>
                <button
                  onClick={() => setSearchTerm('')}
                  className="mt-3 text-xs bg-[#3C3C3B] hover:bg-[#F39453] text-white px-4 py-2 rounded-lg cursor-pointer transition"
                >
                  Limpiar búsqueda
                </button>
              </div>
            )}
          </div>
        </main>
      </div>

      <div id="servicios" className="scroll-mt-28"><TrustFeatures /></div>
      <div id="nosotros" className="scroll-mt-28"><AboutUs /></div>
      <div id="financiamiento" className="scroll-mt-28"><BrandBanner socialLinks={socialLinks} /></div>
      <div id="contacto" className="scroll-mt-28"><Footer products={products} /></div>
    </div>
  );
}
