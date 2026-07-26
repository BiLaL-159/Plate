import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Star, Clock, MapPin, ChevronLeft, Plus, ShoppingCart, Trash, RefreshCw, Bell } from 'lucide-react';
import { apiGet } from '@/lib/api';
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import ScrollToTop from '@/components/ScrollToTop';
import { toast } from "sonner";

interface MenuItem {
  id: string;
  name: string;
  price: number;
  image: string;
  description: string;
}

interface MenuSection {
  title: string;
  items: MenuItem[];
}

interface RestaurantDetail {
  id: string;
  name: string;
  image?: string;
  imageUrl?: string;
  cuisine?: string;
  tags?: string[];
  rating?: number;
  deliveryTime?: string;
  deliveryEstimateMinutes?: { min: number; max: number };
  priceRange?: string;
  description?: string;
  menu?: Array<{ name: string; description?: string; items: Array<{ name: string; description?: string; imageUrl?: string; priceCents?: number; isAvailable?: boolean }> }>;
}

const OrderStatus = ({ orderId }: { orderId: string | null }) => {
  const [status, setStatus] = useState<'pending' | 'preparing' | 'ready' | 'delivering' | 'delivered' | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  useEffect(() => {
    if (!orderId) return;
    
    setStatus('pending');
    setLastUpdate(new Date());
    
    const updateInterval = setInterval(() => {
      setStatus(currentStatus => {
        if (!currentStatus) return 'pending';
        
        const statusFlow: Record<string, 'pending' | 'preparing' | 'ready' | 'delivering' | 'delivered'> = {
          'pending': 'preparing',
          'preparing': 'ready',
          'ready': 'delivering',
          'delivering': 'delivered',
          'delivered': 'delivered'
        };
        
        const newStatus = statusFlow[currentStatus];
        if (newStatus !== currentStatus) {
          setLastUpdate(new Date());
          toast.info(`Order status updated to: ${newStatus.toUpperCase()}`, {
            icon: <Bell className="h-4 w-4" />
          });
        }
        
        return newStatus;
      });
    }, 30000);
    
    return () => clearInterval(updateInterval);
  }, [orderId]);
  
  if (!status || !orderId) return null;
  
  const statusColors: Record<string, string> = {
    'pending': 'bg-yellow-100 text-yellow-800',
    'preparing': 'bg-blue-100 text-blue-800',
    'ready': 'bg-green-100 text-green-800',
    'delivering': 'bg-purple-100 text-purple-800',
    'delivered': 'bg-gray-100 text-gray-800'
  };
  
  return (
    <div className="border rounded-lg p-4 mt-4 bg-background shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-medium">Order Status</h3>
        <Badge variant="outline" className="flex gap-1">
          <RefreshCw className="h-3 w-3 animate-spin" />
          Live Updates
        </Badge>
      </div>
      
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-muted-foreground">Order #{orderId.slice(-4)}</span>
          <span className="text-sm text-muted-foreground">
            {lastUpdate ? `Updated: ${lastUpdate.toLocaleTimeString()}` : ''}
          </span>
        </div>
        
        <div className="flex items-center">
          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[status]}`}>
            {status.toUpperCase()}
          </span>
          
          <div className="ml-4 flex-1">
            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
              <div 
                className="h-full bg-primary transition-all duration-500"
                style={{ 
                  width: status === 'pending' ? '20%' : 
                        status === 'preparing' ? '40%' :
                        status === 'ready' ? '60%' :
                        status === 'delivering' ? '80%' : '100%' 
                }}
              ></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const MenuItemCard = ({ item, onAddToCart }: { item: MenuItem; onAddToCart: (item: MenuItem) => void }) => {
  return (
    <div className="flex flex-col md:flex-row gap-4 p-4 border rounded-lg hover:border-primary/50 hover:bg-secondary/20 transition-colors">
      <div className="md:w-1/4 h-48 md:h-32 overflow-hidden rounded-md">
        <img 
          src={item.image} 
          alt={item.name} 
          className="w-full h-full object-cover"
        />
      </div>
      
      <div className="md:w-3/4 flex flex-col justify-between">
        <div>
          <div className="flex justify-between items-start">
            <h3 className="font-medium text-lg">{item.name}</h3>
            <p className="font-medium text-lg">${item.price.toFixed(2)}</p>
          </div>
          <p className="text-muted-foreground mt-1">{item.description}</p>
        </div>
        
        <div className="mt-3 flex justify-end">
          <Button 
            size="sm" 
            onClick={() => onAddToCart(item)}
            className="group"
          >
            <Plus className="mr-1 h-4 w-4 transition-transform group-hover:scale-110" />
            Add to Cart
          </Button>
        </div>
      </div>
    </div>
  );
};

const RestaurantMenu = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<string>('featured');
  const [cartItems, setCartItems] = useState<{ item: MenuItem; quantity: number }[]>([]);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [restaurant, setRestaurant] = useState<RestaurantDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  useEffect(() => {
    if (!id) return;

    let isMounted = true;

    const loadRestaurant = async () => {
      try {
        const response = await apiGet<{ restaurant: RestaurantDetail }>('/api/restaurants/' + id);
        if (!isMounted) return;
        setRestaurant(response.restaurant);
        setError(null);
      } catch (err) {
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Unable to load restaurant');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadRestaurant();

    try {
      const savedCart = localStorage.getItem(`cart-${id}`);
      if (savedCart) {
        setCartItems(JSON.parse(savedCart));
      }
    } catch (error) {
      console.error('Error loading cart:', error);
    }

    return () => {
      isMounted = false;
    };
  }, [id]);
  
  useEffect(() => {
    if (!id) return;
    localStorage.setItem(`cart-${id}`, JSON.stringify(cartItems));
  }, [cartItems, id]);
  
  useEffect(() => {
    window.scrollTo({
      top: 0,
      behavior: 'instant'
    });
  }, [id]);
  
  if (loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-grow pt-24 pb-16 flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold mb-4">Loading restaurant...</h1>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !restaurant) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-grow pt-24 pb-16 flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold mb-4">{error || 'Restaurant not found'}</h1>
            <Link to="/restaurants">
              <Button>Back to Restaurants</Button>
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }
  
  const menuSections: MenuSection[] = (restaurant.menu || []).map((category) => ({
    title: category.name,
    items: (category.items || []).map((item, index) => ({
      id: `${category.name}-${index}`,
      name: item.name,
      price: (item.priceCents || 0) / 100,
      image: item.imageUrl || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&q=80&w=300&h=200',
      description: item.description || 'Freshly prepared dish.',
    })),
  }));
  
  const handleAddToCart = (item: MenuItem) => {
    setCartItems(prev => {
      const existingItem = prev.find(cartItem => cartItem.item.id === item.id);
      
      if (existingItem) {
        return prev.map(cartItem => 
          cartItem.item.id === item.id 
            ? { ...cartItem, quantity: cartItem.quantity + 1 } 
            : cartItem
        );
      } else {
        return [...prev, { item, quantity: 1 }];
      }
    });
    
    toast("Added to cart", {
      description: `${item.name} has been added to your cart.`,
      action: {
        label: "View Cart",
        onClick: () => console.log("View cart clicked")
      },
    });
  };
  
  const handleRemoveFromCart = (itemId: string) => {
    setCartItems(prev => {
      const existingItem = prev.find(cartItem => cartItem.item.id === itemId);
      
      if (existingItem && existingItem.quantity > 1) {
        return prev.map(cartItem => 
          cartItem.item.id === itemId 
            ? { ...cartItem, quantity: cartItem.quantity - 1 } 
            : cartItem
        );
      } else {
        return prev.filter(cartItem => cartItem.item.id !== itemId);
      }
    });
    
    toast("Removed from cart", {
      description: "Item removed from your cart.",
    });
  };
  
  const handleDeleteFromCart = (itemId: string) => {
    setCartItems(prev => prev.filter(cartItem => cartItem.item.id !== itemId));
    
    toast("Removed from cart", {
      description: "Item removed from your cart.",
    });
  };
  
  const totalItems = cartItems.reduce((total, item) => total + item.quantity, 0);
  const totalPrice = cartItems.reduce((total, item) => total + (item.item.price * item.quantity), 0);
  
  const handleCheckout = () => {
    const newOrderId = `ORD-${Date.now().toString().slice(-6)}`;
    setOrderId(newOrderId);
    
    navigate('/checkout', {
      state: {
        cartItems,
        restaurantName: restaurant.name,
        restaurantId: restaurant.id,
        orderId: newOrderId
      }
    });
  };
  
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      
      <main className="flex-grow pt-16 pb-16">
        <div 
          className="h-64 md:h-80 relative"
          style={{
            backgroundImage: `url(${restaurant.image})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent opacity-60"></div>
          <div className="absolute inset-0 flex flex-col justify-end p-6 md:p-12">
            <div className="container mx-auto">
              <Link to="/restaurants" className="inline-flex items-center text-white mb-4 hover:underline">
                <ChevronLeft className="h-4 w-4 mr-1" />
                Back to Restaurants
              </Link>
              <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">{restaurant.name}</h1>
              <div className="flex flex-wrap items-center gap-3 text-white">
                <div className="flex items-center gap-1">
                  <Star className="w-4 h-4 text-food-yellow fill-food-yellow" />
                  <span className="font-medium">{restaurant.rating}</span>
                </div>
                <span>•</span>
                <span>{restaurant.cuisine}</span>
                <span>•</span>
                <div className="flex items-center gap-1">
                  <Clock className="w-4 h-4" />
                  <span>{restaurant.deliveryTime || `${restaurant.deliveryEstimateMinutes?.min ?? 15}-${restaurant.deliveryEstimateMinutes?.max ?? 30} min`}</span>
                </div>
                <span>•</span>
                <div className="flex items-center gap-1">
                  <MapPin className="w-4 h-4" />
                  <span>{restaurant.priceRange || '$$'}</span>
                </div>
                <span>•</span>
                <span>{restaurant.cuisine || 'Local favorites'}</span>
              </div>
            </div>
          </div>
        </div>
        
        <div className="container mx-auto px-6 py-8">
          <p className="text-lg text-muted-foreground mb-8">{restaurant.description}</p>
          
          <div className="flex flex-col lg:flex-row gap-8">
            <div className="flex-grow">
              <Tabs defaultValue="featured" className="w-full" onValueChange={setActiveTab}>
                <TabsList className="mb-6 flex w-full h-auto flex-wrap gap-2">
                  {menuSections.map(section => (
                    <TabsTrigger 
                      key={section.title.toLowerCase()} 
                      value={section.title.toLowerCase()}
                      className="flex-1 px-4 py-2"
                    >
                      {section.title}
                    </TabsTrigger>
                  ))}
                </TabsList>
                
                {menuSections.map(section => (
                  <TabsContent 
                    key={section.title.toLowerCase()} 
                    value={section.title.toLowerCase()} 
                    className="space-y-4"
                  >
                    {section.items.map(item => (
                      <MenuItemCard 
                        key={item.id} 
                        item={item} 
                        onAddToCart={handleAddToCart}
                      />
                    ))}
                  </TabsContent>
                ))}
              </Tabs>
            </div>
            
            <div className="lg:w-1/3">
              <div className="sticky top-24 bg-white border rounded-lg p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-semibold">Your Order</h2>
                  <Badge variant="outline" className="font-semibold">
                    {restaurant.deliveryTime}
                  </Badge>
                </div>
                
                <OrderStatus orderId={orderId} />
                
                {cartItems.length > 0 ? (
                  <>
                    <div className="space-y-4 mb-6 max-h-96 overflow-y-auto">
                      {cartItems.map((cartItem, index) => (
                        <div key={index} className="flex justify-between items-center">
                          <div className="flex items-center">
                            <span className="font-medium mr-2">{cartItem.quantity}x</span>
                            <span>{cartItem.item.name}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span>${(cartItem.item.price * cartItem.quantity).toFixed(2)}</span>
                            <div className="flex items-center border rounded-md">
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-7 w-7 rounded-none border-r" 
                                onClick={() => handleRemoveFromCart(cartItem.item.id)}
                              >
                                <span className="text-lg font-bold">-</span>
                              </Button>
                              <div className="w-8 flex items-center justify-center">
                                <span className="text-sm">{cartItem.quantity}</span>
                              </div>
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-7 w-7 rounded-none border-l" 
                                onClick={() => handleAddToCart(cartItem.item)}
                              >
                                <span className="text-lg font-bold">+</span>
                              </Button>
                            </div>
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-7 w-7 text-red-500 hover:text-red-700 hover:bg-red-50"
                              onClick={() => handleDeleteFromCart(cartItem.item.id)}
                            >
                              <Trash className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                    
                    <div className="border-t pt-4 mb-6">
                      <div className="flex justify-between items-center font-medium">
                        <span>Subtotal</span>
                        <span>${totalPrice.toFixed(2)}</span>
                      </div>
                    </div>
                    
                    <Button className="w-full" onClick={handleCheckout}>
                      <ShoppingCart className="mr-2 h-4 w-4" />
                      Proceed to Checkout ({totalItems} {totalItems === 1 ? 'item' : 'items'})
                    </Button>
                  </>
                ) : (
                  <div className="text-center py-8">
                    <ShoppingCart className="mx-auto h-10 w-10 text-muted-foreground mb-3" />
                    <h3 className="font-medium mb-1">Your cart is empty</h3>
                    <p className="text-muted-foreground text-sm mb-4">Add items from the menu to get started</p>
                    <Button 
                      variant="outline" 
                      onClick={() => setActiveTab('featured')}
                    >
                      Browse Menu
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
      
      <Footer />
      <ScrollToTop />
    </div>
  );
};

export default RestaurantMenu;
