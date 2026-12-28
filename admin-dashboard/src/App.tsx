import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Layout } from './components/Layout';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Products } from './pages/Products';
import { ProductForm } from './pages/ProductForm';
import { ImportProducts } from './pages/ImportProducts';
import { Categories } from './pages/Categories';
import { CategoryForm } from './pages/CategoryForm';
import { Promotions } from './pages/Promotions';
import { Orders } from './pages/Orders';
import { Customers } from './pages/Customers';
import { Admins } from './pages/Admins';
import { Drivers } from './pages/Drivers';
import { Trips } from './pages/Trips';
import { VehicleRates } from './pages/VehicleRates';
import { Places } from './pages/Places';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="products" element={<Products />} />
            <Route path="products/new" element={<ProductForm />} />
            <Route path="products/import" element={<ImportProducts />} />
            <Route path="products/:id/edit" element={<ProductForm />} />
            <Route path="categories" element={<Categories />} />
            <Route path="categories/new" element={<CategoryForm />} />
            <Route path="categories/:id/edit" element={<CategoryForm />} />
            <Route path="orders" element={<Orders />} />
            <Route path="promotions" element={<Promotions />} />
            <Route path="trips" element={<Trips />} />
            <Route path="drivers" element={<Drivers />} />
            <Route path="vehicle-rates" element={<VehicleRates />} />
            <Route path="places" element={<Places />} />
            <Route path="customers" element={<Customers />} />
            <Route path="admins" element={<Admins />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
