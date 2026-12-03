import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine, Bell, Boxes, Check, ChevronDown, ChevronRight, CircleHelp,
  LayoutDashboard, LogOut, Megaphone, Menu, MoreHorizontal, Pencil,
  Package, Plus, Search, Settings, ShieldCheck, SlidersHorizontal, Tag,
  Trash2, UserRound, Users, X,
} from 'lucide-react';
import { categoriesList, initialProducts } from './data/products';
import { apiRequest } from './data/api';
import { defaultSocialLinks } from './data/socialLinks';
import AdminLogin from './AdminLogin';
import './Admin.css';

const navigation = [
  { label: 'General', items: [{ id: 'dashboard', label: 'Panel principal', icon: LayoutDashboard }] },
  { label: 'Tienda', items: [
    { id: 'products', label: 'Productos', icon: Package },
    { id: 'inventory', label: 'Inventario', icon: Boxes },
    { id: 'categories', label: 'Categorías', icon: Tag },
    { id: 'offers', label: 'Ofertas', icon: Megaphone },
  ] },
  { label: 'Administración', items: [
    { id: 'settings', label: 'Configuración', icon: Settings },
    { id: 'account', label: 'Mi cuenta', icon: UserRound },
    { id: 'users', label: 'Usuarios', icon: Users },
  ] },
];

const readStored = (key, fallback) => {
  const stored = localStorage.getItem(key);
  return stored ? JSON.parse(stored) : fallback;
};

const currency = new Intl.NumberFormat('es-DO', {
  style: 'currency',
  currency: 'DOP',
  maximumFractionDigits: 0,
});

function ProductDialog({ product, categories, onClose, onSave }) {
  const [form, setForm] = useState(() => product || {
    name: '', category: categories[0] || '', price: '', image: '', stock: 0, soldCount: 0, tag: '',
  });
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const submit = (event) => {
    event.preventDefault();
    onSave({
      ...form,
      id: product?.id ?? Date.now(),
      price: Number(form.price) || 0,
      stock: Math.max(0, Number(form.stock) || 0),
      soldCount: Math.max(0, Number(form.soldCount) || 0),
    });
  };

  return (
    <div className="admin-modal-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="product-dialog-title">
        <div className="admin-modal-heading">
          <div>
            <p className="admin-eyebrow">{product ? 'ACTUALIZAR CATÁLOGO' : 'AMPLIAR CATÁLOGO'}</p>
            <h2 id="product-dialog-title">{product ? 'Editar producto' : 'Nuevo producto'}</h2>
          </div>
          <button className="admin-icon-button" onClick={onClose} aria-label="Cerrar"><X size={19} /></button>
        </div>
        <form className="admin-form" onSubmit={submit}>
          <label className="admin-field admin-field-wide">
            Nombre del producto
            <input autoFocus required value={form.name} onChange={event => update('name', event.target.value)} placeholder="Ej. Sofá modular de 3 puestos" />
          </label>
          <label className="admin-field">
            Categoría
            <select value={form.category} onChange={event => update('category', event.target.value)}>
              {categories.map(category => <option key={category}>{category}</option>)}
              {!categories.length && <option value="">Crea una categoría primero</option>}
            </select>
          </label>
          <label className="admin-field">
            Precio (DOP)
            <input min="0" required type="number" value={form.price} onChange={event => update('price', event.target.value)} placeholder="0" />
          </label>
          <label className="admin-field">
            Existencias
            <input min="0" required type="number" value={form.stock ?? 0} onChange={event => update('stock', event.target.value)} />
          </label>
          <label className="admin-field">
            Unidades vendidas
            <input min="0" required type="number" value={form.soldCount ?? 0} onChange={event => update('soldCount', event.target.value)} />
          </label>
          <label className="admin-field">
            Etiqueta
            <input value={form.tag || ''} onChange={event => update('tag', event.target.value)} placeholder="Nuevo, Oferta..." />
          </label>
          <label className="admin-field admin-field-wide">
            URL de imagen
            <input type="url" value={form.image || ''} onChange={event => update('image', event.target.value)} placeholder="https://..." />
          </label>
          <div className="admin-modal-actions admin-field-wide">
            <button type="button" className="admin-button admin-button-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="admin-button admin-button-primary"><Check size={16} /> Guardar producto</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function App() {
  const [products, setProducts] = useState(() => readStored('habitat_admin_products', initialProducts));
  const [categories, setCategories] = useState(() => readStored('habitat_admin_categories', categoriesList));
  const [databaseCategories, setDatabaseCategories] = useState([]);
  const [databaseMode, setDatabaseMode] = useState('checking');
  const [settings, setSettings] = useState(() => readStored('habitat_admin_settings', { lowStockAlert: true, emailUpdates: false }));
  const [socialLinks, setSocialLinks] = useState(defaultSocialLinks);
  const [socialLinksError, setSocialLinksError] = useState('');
  const [socialLinksSaving, setSocialLinksSaving] = useState(false);
  const [authUser, setAuthUser] = useState(null);
  const [authStatus, setAuthStatus] = useState('checking');
  const [authError, setAuthError] = useState('');
  const [users, setUsers] = useState([]);
  const [usersError, setUsersError] = useState('');
  const [offers, setOffers] = useState([]);
  const [offersError, setOffersError] = useState('');
  const [offerForm, setOfferForm] = useState({ id: null, message: '', isActive: true });
  const [activePage, setActivePage] = useState('dashboard');
  const [query, setQuery] = useState('');
  const [dialogProduct, setDialogProduct] = useState(undefined);
  const [categoryName, setCategoryName] = useState('');
  const [newUser, setNewUser] = useState({ name: '', username: '', email: '', password: '', role: 'editor' });
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const previousTitle = document.title;
    const robotsMeta = document.querySelector('meta[name="robots"]');
    const previousRobots = robotsMeta?.content;
    document.title = 'Administración | Muebles Hábitat';
    if (robotsMeta) robotsMeta.content = 'noindex, nofollow';
    return () => {
      document.title = previousTitle;
      if (robotsMeta && previousRobots) robotsMeta.content = previousRobots;
    };
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest('/api/auth/me')
      .then(({ user }) => {
        if (active) {
          setAuthUser(user);
          setAuthStatus('authenticated');
        }
      })
      .catch(error => {
        if (!active) return;
        if (error.status === 401) {
          setAuthStatus('anonymous');
          return;
        }
        setAuthError(error.message);
        setAuthStatus('error');
      });
    return () => { active = false; };
  }, []);

  useEffect(() => localStorage.setItem('habitat_admin_products', JSON.stringify(products)), [products]);
  useEffect(() => localStorage.setItem('habitat_admin_categories', JSON.stringify(categories)), [categories]);
  useEffect(() => localStorage.setItem('habitat_admin_settings', JSON.stringify(settings)), [settings]);

  useEffect(() => {
    let active = true;
    const loadDatabase = async () => {
      try {
        const health = await apiRequest('/api/health');
        if (!health.databaseConfigured || !health.databaseConnected) {
          if (active) setDatabaseMode('local');
          return;
        }
        const [databaseProducts, databaseCategoryRows] = await Promise.all([
          apiRequest('/api/products'),
          apiRequest('/api/categories'),
        ]);
        if (active) {
          setProducts(databaseProducts);
          setCategories(databaseCategoryRows.map(category => category.name));
          setDatabaseCategories(databaseCategoryRows);
          setDatabaseMode('connected');
        }
      } catch {
        if (active) setDatabaseMode('offline');
      }
    };
    loadDatabase();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (authUser?.role !== 'admin') {
      return undefined;
    }
    let active = true;
    apiRequest('/api/users')
      .then(databaseUsers => {
        if (active) {
          setUsers(databaseUsers);
          setUsersError('');
        }
      })
      .catch(error => { if (active) setUsersError(error.message); });
    return () => { active = false; };
  }, [authUser]);

  useEffect(() => {
    if (authUser?.role !== 'admin') {
      return undefined;
    }
    let active = true;
    apiRequest('/api/settings/social-links')
      .then(({ socialLinks: savedLinks }) => {
        if (active) {
          setSocialLinks(savedLinks);
          setSocialLinksError('');
        }
      })
      .catch(error => { if (active) setSocialLinksError(error.message); });
    return () => { active = false; };
  }, [authUser]);

  useEffect(() => {
    if (authUser?.role !== 'admin') {
      return undefined;
    }
    let active = true;
    apiRequest('/api/admin/offers')
      .then(databaseOffers => {
        if (active) {
          setOffers(databaseOffers);
          setOffersError('');
        }
      })
      .catch(error => { if (active) setOffersError(error.message); });
    return () => { active = false; };
  }, [authUser]);

  const activeLabel = navigation.flatMap(group => group.items).find(item => item.id === activePage)?.label;
  const visibleNavigation = authUser?.role === 'admin'
    ? navigation
    : navigation.map(group => ({ ...group, items: group.items.filter(item => !['users', 'offers'].includes(item.id)) }));
  const filteredProducts = useMemo(() => products.filter(product =>
    `${product.name} ${product.category}`.toLowerCase().includes(query.toLowerCase()),
  ), [products, query]);
  const stockCount = products.reduce((sum, product) => sum + (Number(product.stock) || 0), 0);
  const lowStockCount = products.filter(product => product.stock != null && Number(product.stock) <= 5).length;

  const showNotice = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 2600);
  };

  if (authStatus === 'checking') {
    return <main className="admin-login-page"><p role="status">Verificando acceso…</p></main>;
  }
  if (authStatus === 'error') {
    return (
      <main className="admin-login-page">
        <section className="admin-login-card" aria-labelledby="admin-auth-error-title">
          <p className="admin-eyebrow">MUEBLES HÁBITAT</p>
          <h1 id="admin-auth-error-title">No se pudo verificar la sesión</h1>
          <p className="admin-login-description" role="alert">{authError}</p>
          <button className="admin-button admin-button-primary" onClick={() => window.location.reload()}>
            Reintentar
          </button>
        </section>
      </main>
    );
  }
  if (!authUser) {
    return <AdminLogin onLogin={user => { setAuthUser(user); setAuthStatus('authenticated'); }} />;
  }

  const saveProduct = async (product) => {
    try {
      if (databaseMode !== 'connected') {
        throw new Error('La base de datos no está disponible.');
      }
      const exists = products.some(item => item.id === product.id);
      const savedProduct = await apiRequest(exists ? `/api/products/${product.id}` : '/api/products', {
        method: exists ? 'PUT' : 'POST',
        body: JSON.stringify(product),
      });
      setProducts(current => current.some(item => item.id === savedProduct.id)
        ? current.map(item => item.id === savedProduct.id ? savedProduct : item)
        : [savedProduct, ...current]);
      setDialogProduct(undefined);
      showNotice('Producto guardado correctamente.');
    } catch (error) {
      showNotice(`No se pudo guardar: ${error.message}`);
    }
  };

  const removeProduct = async (id) => {
    if (!window.confirm('¿Quieres eliminar este producto del catálogo?')) return;
    try {
      if (databaseMode !== 'connected') {
        throw new Error('La base de datos no está disponible.');
      }
      await apiRequest(`/api/products/${id}`, { method: 'DELETE' });
      setProducts(current => current.filter(product => product.id !== id));
      showNotice('Producto eliminado.');
    } catch (error) {
      showNotice(`No se pudo eliminar: ${error.message}`);
    }
  };

  const addCategory = async (event) => {
    event.preventDefault();
    const name = categoryName.trim();
    if (!name || categories.some(category => category.toLowerCase() === name.toLowerCase())) return;
    try {
      if (databaseMode !== 'connected') {
        throw new Error('La base de datos no está disponible.');
      }
      const savedCategory = await apiRequest('/api/categories', { method: 'POST', body: JSON.stringify({ name }) });
      setCategories(current => [...current, name]);
      setDatabaseCategories(current => [...current, savedCategory]);
      setCategoryName('');
      showNotice('Categoría añadida.');
    } catch (error) {
      showNotice(`No se pudo añadir: ${error.message}`);
    }
  };

  const removeCategory = async (categoryNameToRemove) => {
    if (!window.confirm(`¿Eliminar la categoría "${categoryNameToRemove}"?`)) return;
    try {
      if (databaseMode !== 'connected') {
        throw new Error('La base de datos no está disponible.');
      }
      const databaseCategory = databaseCategories.find(category => category.name === categoryNameToRemove);
      if (!databaseCategory) {
        throw new Error('No se encontró la categoría en la base de datos.');
      }
      await apiRequest(`/api/categories/${databaseCategory.id}`, { method: 'DELETE' });
      setCategories(current => current.filter(category => category !== categoryNameToRemove));
      setDatabaseCategories(current => current.filter(category => category.name !== categoryNameToRemove));
      showNotice('Categoría eliminada.');
    } catch (error) {
      showNotice(`No se pudo eliminar: ${error.message}`);
    }
  };

  const addUser = async (event) => {
    event.preventDefault();
    try {
      const savedUser = await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      setUsers(current => [...current, savedUser]);
      setNewUser({ name: '', username: '', email: '', password: '', role: 'editor' });
      showNotice('Usuario añadido.');
    } catch (error) {
      showNotice(`No se pudo añadir: ${error.message}`);
    }
  };

  const removeUser = async (user) => {
    if (!window.confirm(`¿Eliminar la cuenta de "${user.name}"?`)) return;
    try {
      await apiRequest(`/api/users/${user.id}`, { method: 'DELETE' });
      setUsers(current => current.filter(item => item.id !== user.id));
      showNotice('Usuario eliminado.');
    } catch (error) {
      showNotice(`No se pudo eliminar: ${error.message}`);
    }
  };

  const saveOffer = async (event) => {
    event.preventDefault();
    const isEditing = offerForm.id !== null;
    try {
      const savedOffer = await apiRequest(
        isEditing ? `/api/admin/offers/${offerForm.id}` : '/api/admin/offers',
        {
          method: isEditing ? 'PUT' : 'POST',
          body: JSON.stringify({ message: offerForm.message, isActive: offerForm.isActive }),
        },
      );
      setOffers(current => isEditing
        ? current.map(offer => offer.id === savedOffer.id ? savedOffer : offer)
        : [...current, savedOffer]);
      setOfferForm({ id: null, message: '', isActive: true });
      setOffersError('');
      showNotice(isEditing ? 'Oferta actualizada.' : 'Oferta creada.');
    } catch (error) {
      setOffersError(error.message);
    }
  };

  const editOffer = (offer) => {
    setOfferForm({ id: offer.id, message: offer.message, isActive: offer.isActive });
    setOffersError('');
  };

  const toggleOffer = async (offer) => {
    try {
      const updatedOffer = await apiRequest(`/api/admin/offers/${offer.id}`, {
        method: 'PUT',
        body: JSON.stringify({ message: offer.message, isActive: !offer.isActive }),
      });
      setOffers(current => current.map(item => item.id === updatedOffer.id ? updatedOffer : item));
      setOffersError('');
      showNotice(updatedOffer.isActive ? 'Oferta activada.' : 'Oferta desactivada.');
    } catch (error) {
      setOffersError(error.message);
    }
  };

  const removeOffer = async (offer) => {
    if (!window.confirm('¿Eliminar esta oferta del carrusel?')) return;
    try {
      await apiRequest(`/api/admin/offers/${offer.id}`, { method: 'DELETE' });
      setOffers(current => current.filter(item => item.id !== offer.id));
      if (offerForm.id === offer.id) {
        setOfferForm({ id: null, message: '', isActive: true });
      }
      setOffersError('');
      showNotice('Oferta eliminada.');
    } catch (error) {
      setOffersError(error.message);
    }
  };

  const saveSocialLinks = async (event) => {
    event.preventDefault();
    setSocialLinksSaving(true);
    try {
      const { socialLinks: savedLinks } = await apiRequest('/api/admin/settings/social-links', {
        method: 'PUT',
        body: JSON.stringify({ socialLinks }),
      });
      setSocialLinks(savedLinks);
      setSocialLinksError('');
      showNotice('Enlaces de redes sociales guardados.');
    } catch (error) {
      setSocialLinksError(error.message);
    } finally {
      setSocialLinksSaving(false);
    }
  };

  const logout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
      setAuthUser(null);
      setAuthStatus('anonymous');
      setUsers([]);
      setOffers([]);
      setActivePage('dashboard');
    } catch (error) {
      showNotice(`No se pudo cerrar sesión: ${error.message}`);
    }
  };

  const renderProducts = (inventory = false) => (
    <section className="admin-card">
      <div className="admin-table-toolbar">
        <div>
          <h2>{inventory ? 'Existencias de productos' : 'Todos los productos'}</h2>
          <p>{inventory ? 'Consulta y actualiza las unidades disponibles.' : `${products.length} productos en tu catálogo`}</p>
        </div>
        <div className="admin-toolbar-actions">
          <label className="admin-search">
            <Search size={16} />
            <input aria-label="Buscar producto" placeholder="Buscar producto..." value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          {!inventory && <button className="admin-button admin-button-primary" onClick={() => setDialogProduct(null)}><Plus size={17} /> Nuevo producto</button>}
        </div>
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr>
            <th>Producto</th><th>Categoría</th>{inventory ? <th>Existencias</th> : <th>Precio</th>}
            {!inventory && <th>Estado</th>}<th aria-label="Acciones"></th>
          </tr></thead>
          <tbody>
            {filteredProducts.map(product => (
              <tr key={product.id}>
                <td><div className="admin-product-cell">
                  <img src={product.image || ''} alt="" onError={event => { event.currentTarget.style.visibility = 'hidden'; }} />
                  <div><strong>{product.name}</strong><span>SKU-{String(product.id).padStart(4, '0')}</span></div>
                </div></td>
                <td><span className="admin-category-pill">{product.category}</span></td>
                {inventory
                  ? <td><span className={`admin-stock ${Number(product.stock) <= 5 ? 'admin-stock-low' : ''}`}>{product.stock ?? '—'} {product.stock == null ? '' : 'unidades'}</span></td>
                  : <td className="admin-price">{currency.format(Number(product.price) || 0)}</td>}
                {!inventory && <td><span className={`admin-status ${product.stock == null ? 'admin-status-pending' : Number(product.stock) > 0 ? 'admin-status-active' : 'admin-status-draft'}`}><i />{product.stock == null ? 'Sin registrar' : Number(product.stock) > 0 ? 'Disponible' : 'Sin existencias'}</span></td>}
                <td><div className="admin-row-actions">
                  {inventory && <button className="admin-icon-button" title="Editar existencias" onClick={() => setDialogProduct(product)}><SlidersHorizontal size={17} /></button>}
                  {!inventory && <button className="admin-icon-button" title="Editar producto" onClick={() => setDialogProduct(product)}><MoreHorizontal size={18} /></button>}
                  <button className="admin-icon-button admin-danger-button" title="Eliminar producto" onClick={() => removeProduct(product.id)}><Trash2 size={16} /></button>
                </div></td>
              </tr>
            ))}
            {!filteredProducts.length && <tr><td className="admin-empty" colSpan="5">No hay productos que coincidan con la búsqueda.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );

  const renderContent = () => {
    if (activePage === 'products') return renderProducts();
    if (activePage === 'inventory') return renderProducts(true);
    if (activePage === 'categories') return (
      <div className="admin-card admin-category-manager">
        <div className="admin-card-heading"><div><h2>Categorías del catálogo</h2><p>Organiza tus productos para que sean fáciles de encontrar.</p></div></div>
        <form className="admin-inline-form" onSubmit={addCategory}>
          <input required value={categoryName} onChange={event => setCategoryName(event.target.value)} placeholder="Nombre de la nueva categoría" aria-label="Nombre de categoría" />
          <button className="admin-button admin-button-primary" type="submit"><Plus size={17} /> Añadir categoría</button>
        </form>
        <div className="admin-category-list">{categories.map(category => (
          <div className="admin-category-row" key={category}><span className="admin-category-icon"><Tag size={17} /></span><strong>{category}</strong><span>{products.filter(product => product.category === category).length} productos</span>
            <button className="admin-icon-button admin-danger-button" aria-label={`Eliminar ${category}`} onClick={() => removeCategory(category)}><Trash2 size={16} /></button>
          </div>
        ))}</div>
      </div>
    );
    if (activePage === 'offers') return (
      <section className="admin-card admin-offers-card">
        <div className="admin-card-heading">
          <div><h2>Mensajes de ofertas</h2><p>Administra los textos que aparecen debajo del encabezado de la tienda.</p></div>
        </div>
        <form className="admin-offer-form" onSubmit={saveOffer}>
          <label className="admin-field">
            Texto de la oferta
            <textarea
              required
              maxLength="240"
              rows="3"
              value={offerForm.message}
              onChange={event => setOfferForm(current => ({ ...current, message: event.target.value }))}
              placeholder="Ej. ¡Aprovecha 20% de descuento en muebles de sala!"
            />
            <span className="admin-offer-character-count">{offerForm.message.length}/240</span>
          </label>
          <label className="admin-offer-checkbox">
            <input
              type="checkbox"
              checked={offerForm.isActive}
              onChange={event => setOfferForm(current => ({ ...current, isActive: event.target.checked }))}
            />
            Mostrar esta oferta en el carrusel
          </label>
          <div className="admin-offer-form-actions">
            <button className="admin-button admin-button-primary" type="submit">
              <Check size={16} /> {offerForm.id === null ? 'Guardar oferta' : 'Actualizar oferta'}
            </button>
            {offerForm.id !== null && (
              <button
                className="admin-button admin-button-secondary"
                type="button"
                onClick={() => { setOfferForm({ id: null, message: '', isActive: true }); setOffersError(''); }}
              >
                Cancelar edición
              </button>
            )}
          </div>
          {offersError && <p className="admin-login-error" role="alert">{offersError}</p>}
        </form>
        <div className="admin-offer-list">
          {offers.map(offer => (
            <article className="admin-offer-row" key={offer.id}>
              <div className="admin-offer-copy">
                <p>{offer.message}</p>
                <span className={offer.isActive ? 'admin-offer-active' : 'admin-offer-inactive'}>
                  {offer.isActive ? 'Activa en la tienda' : 'Oculta de la tienda'}
                </span>
              </div>
              <div className="admin-offer-actions">
                <button
                  className="admin-button admin-button-secondary"
                  type="button"
                  aria-pressed={offer.isActive}
                  onClick={() => toggleOffer(offer)}
                >
                  {offer.isActive ? 'Desactivar' : 'Activar'}
                </button>
                <button className="admin-icon-button" type="button" aria-label={`Editar oferta: ${offer.message}`} onClick={() => editOffer(offer)}>
                  <Pencil size={16} />
                </button>
                <button className="admin-icon-button admin-danger-button" type="button" aria-label="Eliminar oferta" onClick={() => removeOffer(offer)}>
                  <Trash2 size={16} />
                </button>
              </div>
            </article>
          ))}
          {!offers.length && !offersError && <p className="admin-offer-empty">Aún no has creado ofertas para el carrusel.</p>}
        </div>
      </section>
    );
    if (activePage === 'settings') return (
      <div className="admin-card admin-settings-card">
        <div className="admin-card-heading"><div><h2>Preferencias de la tienda</h2><p>Controla cómo se administra tu catálogo.</p></div></div>
        {[
          { key: 'lowStockAlert', title: 'Alertas de inventario bajo', description: 'Muestra avisos cuando un producto tenga 5 unidades o menos.', icon: Bell },
          { key: 'emailUpdates', title: 'Notificaciones por correo', description: 'Recibe novedades y actualizaciones de administración.', icon: ArrowDownToLine },
        ].map(({ key, title, description, icon: Icon }) => (
          <div className="admin-setting-row" key={key}><span className="admin-setting-icon"><Icon size={18} /></span><div><strong>{title}</strong><p>{description}</p></div>
            <button className={`admin-switch ${settings[key] ? 'is-on' : ''}`} role="switch" aria-checked={settings[key]} aria-label={title} onClick={() => setSettings(current => ({ ...current, [key]: !current[key] }))}><span /></button>
          </div>
        ))}
        {authUser.role === 'admin' && (
          <section className="admin-social-settings">
            <div className="admin-card-heading">
              <div><h2>Redes sociales</h2><p>Configura los enlaces que aparecen en la tienda.</p></div>
            </div>
            <form className="admin-form admin-social-links-form" onSubmit={saveSocialLinks}>
              {[
                { key: 'tiktok', label: 'TikTok' },
                { key: 'facebook', label: 'Facebook' },
                { key: 'instagram', label: 'Instagram' },
              ].map(({ key, label }) => (
                <label className="admin-field" key={key}>
                  Enlace de {label}
                  <input
                    type="url"
                    maxLength="2048"
                    value={socialLinks[key]}
                    onChange={event => setSocialLinks(current => ({ ...current, [key]: event.target.value }))}
                    placeholder={`https://${key}.com/...`}
                    aria-label={`Enlace de ${label}`}
                  />
                </label>
              ))}
              <p className="admin-social-hint admin-field-wide">Deja un campo vacío para ocultar esa red en la tienda.</p>
              {socialLinksError && <p className="admin-login-error admin-field-wide" role="alert">{socialLinksError}</p>}
              <div className="admin-modal-actions admin-field-wide">
                <button className="admin-button admin-button-primary" type="submit" disabled={socialLinksSaving}>
                  {socialLinksSaving ? 'Guardando…' : 'Guardar enlaces'}
                </button>
              </div>
            </form>
          </section>
        )}
        <div className="admin-info-note"><ShieldCheck size={18} /><span>Las preferencias se guardan en este dispositivo; los enlaces sociales se guardan en la tienda.</span></div>
      </div>
    );
    if (activePage === 'account') return (
      <section className="admin-card admin-profile-card">
        <div className="admin-card-heading"><div><h2>Mi cuenta</h2><p>Datos de la cuenta autenticada.</p></div></div>
        <div className="admin-profile-avatar">{authUser.name?.charAt(0)?.toUpperCase() || 'U'}</div>
        <dl className="admin-account-details">
          <div><dt>Nombre</dt><dd>{authUser.name}</dd></div>
          <div><dt>Usuario</dt><dd>{authUser.username}</dd></div>
          <div><dt>Correo electrónico</dt><dd>{authUser.email || 'No registrado'}</dd></div>
          <div><dt>Rol</dt><dd>{authUser.role === 'admin' ? 'Administrador' : 'Editor'}</dd></div>
        </dl>
      </section>
    );
    if (activePage === 'users') return (
      <div className="admin-card">
        <div className="admin-card-heading"><div><h2>Equipo de trabajo</h2><p>Crea cuentas con contraseña para acceder al panel.</p></div></div>
        <form className="admin-user-form" onSubmit={addUser}>
          <input required value={newUser.name} onChange={event => setNewUser(current => ({ ...current, name: event.target.value }))} placeholder="Nombre" aria-label="Nombre del usuario" />
          <input required minLength="3" maxLength="100" pattern="[A-Za-z0-9._-]+" autoComplete="off" value={newUser.username} onChange={event => setNewUser(current => ({ ...current, username: event.target.value }))} placeholder="Usuario" aria-label="Usuario" />
          <input type="email" maxLength="254" value={newUser.email} onChange={event => setNewUser(current => ({ ...current, email: event.target.value }))} placeholder="Correo (opcional)" aria-label="Correo electrónico (opcional)" />
          <input required type="password" minLength="8" maxLength="128" autoComplete="new-password" value={newUser.password} onChange={event => setNewUser(current => ({ ...current, password: event.target.value }))} placeholder="Contraseña (mínimo 8)" aria-label="Contraseña (mínimo 8 caracteres)" />
          <select value={newUser.role} onChange={event => setNewUser(current => ({ ...current, role: event.target.value }))} aria-label="Rol"><option value="editor">Editor</option><option value="admin">Administrador</option></select>
          <button className="admin-button admin-button-primary" type="submit"><Plus size={17} /> Añadir</button>
        </form>
        <div className="admin-user-list">{users.map(user => (
          <div className="admin-user-row" key={user.id}><span className="admin-user-avatar">{user.name.charAt(0).toUpperCase()}</span><div className="admin-user-details"><strong>{user.name}</strong><span>{user.username} · {user.email || 'Sin correo'}</span></div><span className="admin-role">{user.role === 'admin' ? 'Administrador' : 'Editor'}</span>
            {user.id !== authUser.id && <button className="admin-icon-button admin-danger-button" aria-label={`Eliminar a ${user.name}`} onClick={() => removeUser(user)}><Trash2 size={16} /></button>}
          </div>
        ))}</div>
        {usersError && <p className="admin-login-error" role="alert">No se pudieron cargar los usuarios: {usersError}</p>}
        <div className="admin-info-note"><ShieldCheck size={18} /><span>Las contraseñas se protegen con hash y cada usuario inicia sesión con su propia cuenta.</span></div>
      </div>
    );

    return (
      <>
        <div className="admin-welcome">
          <div><p className="admin-eyebrow">RESUMEN DE TU TIENDA</p><h2>¡Hola, {authUser.name?.split(' ')[0] || 'Usuario'}! <span>✦</span></h2><p>Esto es lo que está pasando con tu tienda hoy.</p></div>
          <button className="admin-button admin-button-primary" onClick={() => { setActivePage('products'); setDialogProduct(null); }}><Plus size={17} /> Añadir producto</button>
        </div>
        <div className="admin-stats-grid">
          <article className="admin-stat-card"><span className="admin-stat-icon admin-stat-orange"><Package size={19} /></span><p>Productos en catálogo</p><strong>{products.length}</strong><span className="admin-stat-caption">Productos registrados</span></article>
          <article className="admin-stat-card"><span className="admin-stat-icon admin-stat-green"><Boxes size={19} /></span><p>Unidades en inventario</p><strong>{stockCount}</strong><span className="admin-stat-caption">Unidades registradas</span></article>
          <article className="admin-stat-card"><span className="admin-stat-icon admin-stat-blue"><Tag size={19} /></span><p>Categorías activas</p><strong>{categories.length}</strong><span className="admin-stat-caption">Organizando tu catálogo</span></article>
          <article className="admin-stat-card"><span className="admin-stat-icon admin-stat-pink"><Bell size={19} /></span><p>Inventario bajo</p><strong>{lowStockCount}</strong><span className="admin-stat-caption">Productos con 5 unidades o menos</span></article>
        </div>
        <div className="admin-dashboard-grid">
          <section className="admin-card admin-recent-card">
            <div className="admin-card-heading"><div><h2>Productos recientes</h2><p>Los últimos productos de tu catálogo</p></div><button className="admin-text-button" onClick={() => setActivePage('products')}>Ver catálogo <ChevronRight size={15} /></button></div>
            <div className="admin-recent-list">{products.slice(0, 5).map(product => (
              <div className="admin-recent-row" key={product.id}><img src={product.image || ''} alt="" onError={event => { event.currentTarget.style.visibility = 'hidden'; }} /><div><strong>{product.name}</strong><span>{product.category}</span></div><b>{currency.format(Number(product.price) || 0)}</b></div>
            ))}</div>
          </section>
          <section className="admin-card admin-quick-card">
            <div className="admin-card-heading"><div><h2>Accesos rápidos</h2><p>Continúa con tus tareas</p></div></div>
            {[['products', Package, 'Gestionar productos'], ['inventory', Boxes, 'Revisar inventario'], ['categories', Tag, 'Editar categorías']].map(([page, Icon, text]) => (
              <button className="admin-quick-link" key={page} onClick={() => setActivePage(page)}><span><Icon size={17} /></span>{text}<ChevronRight size={16} /></button>
            ))}
          </section>
        </div>
      </>
    );
  };

  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar ${mobileSidebar ? 'admin-sidebar-open' : ''}`}>
        <a className="admin-brand" href="#" onClick={event => { event.preventDefault(); setActivePage('dashboard'); }}><span className="admin-brand-mark">h</span><span><strong>hábitat</strong><small>ADMINISTRACIÓN</small></span></a>
        <div className="admin-store-switch"><span className="admin-store-avatar">H</span><span><strong>Muebles Hábitat</strong><small>Tienda principal</small></span><ChevronDown size={16} /></div>
        <nav className="admin-navigation" aria-label="Navegación principal">{visibleNavigation.map(group => (
          <div className="admin-nav-group" key={group.label}><span className="admin-nav-heading">{group.label}</span>
            {group.items.map(({ id, label, icon: Icon }) => <button key={id} className={`admin-nav-link ${activePage === id ? 'admin-nav-active' : ''}`} onClick={() => { setActivePage(id); setMobileSidebar(false); setQuery(''); }}><Icon size={18} /><span>{label}</span>{id === 'inventory' && lowStockCount > 0 && <b>{lowStockCount}</b>}</button>)}
          </div>
        ))}</nav>
        <div className="admin-sidebar-bottom"><div className="admin-help-card"><div className="admin-help-icon"><CircleHelp size={18} /></div><strong>¿Necesitas ayuda?</strong><p>Estamos aquí para ayudarte con tu tienda.</p><button onClick={() => showNotice('Pronto tendrás acceso al centro de ayuda.')}>Visitar centro de ayuda <ChevronRight size={14} /></button></div>
          <div className="admin-sidebar-user"><span className="admin-user-avatar">{authUser.name?.charAt(0)?.toUpperCase() || 'U'}</span><div><strong>{authUser.name}</strong><span>{authUser.role === 'admin' ? 'Administrador' : 'Editor'}</span></div><button className="admin-icon-button" aria-label="Ir a mi cuenta" onClick={() => setActivePage('account')}><MoreHorizontal size={19} /></button></div>
        </div>
      </aside>
      {mobileSidebar && <button className="admin-mobile-backdrop" aria-label="Cerrar menú" onClick={() => setMobileSidebar(false)} />}
      <div className="admin-main">
        <header className="admin-topbar"><div className="admin-topbar-left"><button className="admin-icon-button admin-mobile-menu" aria-label="Abrir menú" onClick={() => setMobileSidebar(true)}><Menu size={21} /></button><span>Tu tienda</span><ChevronRight size={15} /><strong>{activeLabel}</strong></div><div className="admin-topbar-right"><span className="admin-store-status"><i /> Tienda activa</span><button className="admin-icon-button admin-topbar-bell" aria-label="Notificaciones" onClick={() => showNotice(lowStockCount ? `${lowStockCount} productos tienen pocas existencias.` : 'No tienes notificaciones pendientes.')}><Bell size={18} />{lowStockCount > 0 && <i />}</button><span className="admin-topbar-avatar">{authUser.name?.charAt(0)?.toUpperCase() || 'U'}</span><button className="admin-logout-button" onClick={logout}><LogOut size={15} /> Cerrar sesión</button></div></header>
        <main className="admin-content"><div className="admin-page-heading"><div><h1>{activeLabel}</h1><p>Administra tu tienda Muebles Hábitat</p></div><span className={`admin-db-badge admin-db-${databaseMode}`}>{databaseMode === 'checking' ? 'Verificando servidor...' : databaseMode === 'connected' ? 'PostgreSQL conectado' : databaseMode === 'offline' ? 'API no disponible · modo local' : 'Base de datos pendiente · modo local'}</span><span className="admin-date-label">{new Intl.DateTimeFormat('es-DO', { dateStyle: 'long' }).format(new Date())}</span></div>{renderContent()}</main>
      </div>
      {dialogProduct !== undefined && <ProductDialog product={dialogProduct} categories={categories} onClose={() => setDialogProduct(undefined)} onSave={saveProduct} />}
      {notice && <div className="admin-toast" role="status"><Check size={17} />{notice}</div>}
    </div>
  );
}

export default App;
