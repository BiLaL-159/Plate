import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Star, Clock, MapPin, Search, SlidersHorizontal } from 'lucide-react';
import { apiGet } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import { Slider } from '@/components/ui/slider';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { cn } from '@/lib/utils';

interface RestaurantRecord {
  id: string;
  _id?: string;
  name: string;
  image?: string;
  imageUrl?: string;
  cuisine: string;
  tags?: string[];
  rating: number;
  deliveryTime?: string;
  deliveryEstimateMinutes?: { min: number; max: number };
  priceRange?: string;
  description?: string;
}

const getRestaurantImage = (restaurant: RestaurantRecord) => restaurant.image || restaurant.imageUrl || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&q=80&w=400&h=250';

const Restaurants = () => {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  
  const [restaurants, setRestaurants] = useState<RestaurantRecord[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filteredRestaurants, setFilteredRestaurants] = useState<RestaurantRecord[]>([]);
  const [cuisineFilter, setCuisineFilter] = useState('all');
  const [priceFilter, setPriceFilter] = useState('all');
  const [ratingFilter, setRatingFilter] = useState([0]);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const restaurantsPerPage = 6;
  
  const cuisines = ['all', ...new Set(restaurants.map(r => r.cuisine.toLowerCase()))];
  
  useEffect(() => {
    let result = restaurants;
    
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(restaurant => 
        restaurant.name.toLowerCase().includes(term) || 
        restaurant.cuisine.toLowerCase().includes(term) ||
        (restaurant.tags || []).some(tag => tag.toLowerCase().includes(term))
      );
    }
    
    if (cuisineFilter !== 'all') {
      result = result.filter(restaurant => 
        restaurant.cuisine.toLowerCase() === cuisineFilter
      );
    }
    
    if (priceFilter !== 'all') {
      result = result.filter(restaurant => restaurant.priceRange === priceFilter);
    }
    
    if (ratingFilter[0] > 0) {
      result = result.filter(restaurant => restaurant.rating >= ratingFilter[0]);
    }
    
    setFilteredRestaurants(result);
    setCurrentPage(1);
  }, [searchTerm, cuisineFilter, priceFilter, ratingFilter, restaurants]);
  
  useEffect(() => {
    let isMounted = true;

    const loadRestaurants = async () => {
      try {
        const response = await apiGet<{ restaurants: RestaurantRecord[] }>('/api/restaurants?limit=20&publicOnly=true');
        if (!isMounted) return;

        const normalizedRestaurants = response.restaurants.map((restaurant) => ({
          ...restaurant,
          id: restaurant.id || restaurant._id || '',
          image: restaurant.image || restaurant.imageUrl,
          tags: restaurant.tags || [],
          rating: restaurant.rating || 0,
          deliveryTime: restaurant.deliveryTime || `${restaurant.deliveryEstimateMinutes?.min ?? 15}-${restaurant.deliveryEstimateMinutes?.max ?? 30} min`,
          priceRange: restaurant.priceRange || '$$',
          description: restaurant.description || 'Freshly prepared meals from this restaurant.',
        }));

        setRestaurants(normalizedRestaurants);
        setFilteredRestaurants(normalizedRestaurants);
        setError(null);
      } catch (err) {
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Unable to load restaurants');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadRestaurants();

    return () => {
      isMounted = false;
    };
  }, []);
  
  const totalPages = Math.ceil(filteredRestaurants.length / restaurantsPerPage);
  const indexOfLastRestaurant = currentPage * restaurantsPerPage;
  const indexOfFirstRestaurant = indexOfLastRestaurant - restaurantsPerPage;
  const currentRestaurants = filteredRestaurants.slice(indexOfFirstRestaurant, indexOfLastRestaurant);
  
  const handlePageChange = (pageNumber: number) => {
    setCurrentPage(pageNumber);
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };
  
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      
      <main className="flex-grow pt-24 pb-16">
        <div className="container mx-auto px-6">
          <div className="space-y-6">
            <h1 className="text-3xl font-bold">Restaurants</h1>
            
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input 
                  placeholder="Search restaurants, cuisines, dishes..." 
                  className="pl-10"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              
              <div className="flex gap-2">
                <Select value={cuisineFilter} onValueChange={setCuisineFilter}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Cuisine" />
                  </SelectTrigger>
                  <SelectContent>
                    {cuisines.map((cuisine, index) => (
                      <SelectItem key={index} value={cuisine}>
                        {cuisine === 'all' ? 'All Cuisines' : cuisine.charAt(0).toUpperCase() + cuisine.slice(1)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                
                <Select value={priceFilter} onValueChange={setPriceFilter}>
                  <SelectTrigger className="w-[150px]">
                    <SelectValue placeholder="Price" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Prices</SelectItem>
                    <SelectItem value="$">$ (Budget)</SelectItem>
                    <SelectItem value="$$">$$ (Moderate)</SelectItem>
                    <SelectItem value="$$$">$$$ (Upscale)</SelectItem>
                    <SelectItem value="$$$$">$$$$ (Fine)</SelectItem>
                  </SelectContent>
                </Select>
                
                <Drawer open={isDrawerOpen} onOpenChange={setIsDrawerOpen}>
                  <DrawerTrigger asChild>
                    <Button variant="outline" className="flex gap-2">
                      <SlidersHorizontal className="h-4 w-4" /> 
                      <span className="hidden md:inline">More Filters</span>
                    </Button>
                  </DrawerTrigger>
                  <DrawerContent>
                    <div className="px-4 py-6 max-w-md mx-auto">
                      <DrawerHeader className="px-0">
                        <DrawerTitle>Filters</DrawerTitle>
                      </DrawerHeader>
                      
                      <div className="space-y-6">
                        <div className="space-y-3">
                          <h3 className="font-medium">Minimum Rating</h3>
                          <div className="space-y-2">
                            <div className="flex justify-between text-xs text-muted-foreground">
                              <span>Any</span>
                              <span>5 Stars</span>
                            </div>
                            <Slider
                              value={ratingFilter}
                              min={0}
                              max={5}
                              step={0.5}
                              onValueChange={setRatingFilter}
                            />
                            <div className="text-center font-medium">{ratingFilter[0]} {ratingFilter[0] === 1 ? 'Star' : 'Stars'}</div>
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex justify-end gap-3 mt-6">
                        <DrawerClose asChild>
                          <Button variant="outline">Cancel</Button>
                        </DrawerClose>
                        <DrawerClose asChild>
                          <Button onClick={() => {
                            setSearchTerm('');
                            setCuisineFilter('all');
                            setPriceFilter('all');
                            setRatingFilter([0]);
                          }}>Reset</Button>
                        </DrawerClose>
                      </div>
                    </div>
                  </DrawerContent>
                </Drawer>
              </div>
            </div>
            
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="h-80 animate-pulse rounded-xl bg-muted" />
                ))}
              </div>
            ) : error ? (
              <div className="rounded-xl border border-dashed border-muted-foreground/20 p-8 text-center text-muted-foreground">
                {error}
              </div>
            ) : filteredRestaurants.length === 0 ? (
              <div className="text-center py-12">
                <h2 className="text-xl font-semibold mb-2">No restaurants found</h2>
                <p className="text-muted-foreground">Try adjusting your filters or search terms</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {currentRestaurants.map(restaurant => (
                    <Link to={`/restaurants/${restaurant.id}`} key={restaurant.id}>
                      <div 
                        className={cn(
                          "group relative rounded-xl overflow-hidden border border-gray-200 shadow-sm hover:shadow-md transition-shadow h-full flex flex-col"
                        )}
                      >
                        <div className="relative h-48 overflow-hidden">
                          <img 
                            src={getRestaurantImage(restaurant)} 
                            alt={restaurant.name} 
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        </div>
                        
                        <div className="p-5 flex-grow flex flex-col">
                          <h3 className="font-semibold text-lg mb-1 group-hover:text-primary transition-colors">{restaurant.name}</h3>
                          <p className="text-muted-foreground text-sm mb-2">{restaurant.cuisine}</p>
                          
                          <div className="flex flex-wrap gap-2 mb-3">
                            {(restaurant.tags || []).slice(0, 3).map((tag, idx) => (
                              <span key={idx} className="text-xs px-2 py-1 bg-muted rounded-full">
                                {tag}
                              </span>
                            ))}
                          </div>
                          
                          <p className="text-muted-foreground text-sm line-clamp-2 mb-3">{restaurant.description}</p>
                          
                          <div className="mt-auto flex flex-wrap gap-3 text-sm">
                            <div className="flex items-center gap-1">
                              <Star className="w-4 h-4 text-food-yellow fill-food-yellow" />
                              <span className="font-medium">{restaurant.rating}</span>
                            </div>
                            
                            <div className="flex items-center gap-1">
                              <Clock className="w-4 h-4 text-food-orange" />
                              <span>{restaurant.deliveryTime}</span>
                            </div>
                            
                            <div className="flex items-center gap-1">
                              <MapPin className="w-4 h-4 text-food-blue" />
                              <span>{restaurant.priceRange || '$$'}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
                
                {totalPages > 1 && (
                  <Pagination className="mt-10 justify-center">
                    <PaginationContent>
                      {currentPage > 1 && (
                        <PaginationItem>
                          <PaginationPrevious onClick={() => handlePageChange(currentPage - 1)} />
                        </PaginationItem>
                      )}
                      
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                        if (
                          page === 1 ||
                          page === totalPages ||
                          (page >= currentPage - 1 && page <= currentPage + 1)
                        ) {
                          return (
                            <PaginationItem key={page}>
                              <PaginationLink
                                isActive={page === currentPage}
                                onClick={() => handlePageChange(page)}
                              >
                                {page}
                              </PaginationLink>
                            </PaginationItem>
                          );
                        }
                        
                        if (page === 2 || page === totalPages - 1) {
                          return (
                            <PaginationItem key={page}>
                              <PaginationEllipsis />
                            </PaginationItem>
                          );
                        }
                        
                        return null;
                      })}
                      
                      {currentPage < totalPages && (
                        <PaginationItem>
                          <PaginationNext onClick={() => handlePageChange(currentPage + 1)} />
                        </PaginationItem>
                      )}
                    </PaginationContent>
                  </Pagination>
                )}
              </>
            )}
          </div>
        </div>
      </main>
      
      <Footer />
    </div>
  );
};

export default Restaurants;
