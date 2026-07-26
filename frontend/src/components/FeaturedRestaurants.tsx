
import React, { useEffect, useState } from 'react';
import { Star, Clock, MapPin, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Link } from 'react-router-dom';
import { apiGet } from '@/lib/api';

interface RestaurantSummary {
  id: string;
  name: string;
  image?: string;
  imageUrl?: string;
  cuisine: string;
  tags?: string[];
  rating: number;
  deliveryTime: string;
  deliveryEstimateMinutes?: { min: number; max: number };
  priceRange?: string;
  description?: string;
  featured?: boolean;
  delay?: number;
}

const RestaurantCard = ({ restaurant }: { restaurant: RestaurantSummary }) => {
  const { id, name, image, imageUrl, cuisine, rating, deliveryTime, deliveryEstimateMinutes, priceRange, featured, delay } = restaurant;
  const fallbackImage = 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&q=80&w=400&h=250';
  const restaurantImage = image || imageUrl || fallbackImage;
  const restaurantTags = restaurant.tags?.slice(0, 3).join(' • ') || cuisine;
  
  return (
    <div 
      className={cn(
        "group relative bg-white rounded-xl overflow-hidden border border-food-100 shadow-soft hover-lift",
        "animate-fade-up"
      )}
      style={{ animationDelay: `${delay ?? 0}ms` }}
    >
      {/* Featured tag */}
      {featured && (
        <div className="absolute top-3 left-3 z-10">
          <span className="inline-flex items-center rounded-full px-3 py-1 text-xs font-medium bg-primary text-white">
            Featured
          </span>
        </div>
      )}
      
      {/* Restaurant image */}
      <div className="relative w-full h-48 overflow-hidden">
        <img 
          src={restaurantImage} 
          alt={name} 
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        
        {/* Image overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
      </div>
      
      {/* Restaurant info */}
      <div className="p-5">
        <h3 className="font-semibold text-lg mb-1">{name}</h3>
        <p className="text-muted-foreground text-sm mb-3">{restaurantTags}</p>
        
        <div className="flex flex-wrap gap-3 text-sm">
          <div className="flex items-center gap-1">
            <Star className="w-4 h-4 text-food-yellow fill-food-yellow" />
            <span className="font-medium">{rating}</span>
          </div>
          
          <div className="flex items-center gap-1">
            <Clock className="w-4 h-4 text-food-orange" />
            <span>{deliveryTime || `${deliveryEstimateMinutes?.min ?? 15}-${deliveryEstimateMinutes?.max ?? 30} min`}</span>
          </div>
          
          <div className="flex items-center gap-1">
            <MapPin className="w-4 h-4 text-food-blue" />
            <span>{priceRange || '$$'}</span>
          </div>
        </div>
      </div>
      
      {/* Hover overlay with button */}
      <div className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity">
        <Link to={`/restaurants/${id}`}>
          <Button variant="default" className="rounded-full shadow-lg">
            View Menu
          </Button>
        </Link>
      </div>
    </div>
  );
};

const FeaturedRestaurants = () => {
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    const loadRestaurants = async () => {
      try {
        const response = await apiGet<{ restaurants: RestaurantSummary[] }>('/api/restaurants?limit=6&publicOnly=true');
        if (isMounted) {
          setRestaurants(response.restaurants.map((restaurant, index) => ({ ...restaurant, featured: index % 2 === 0, delay: index * 100 })));
          setError(null);
        }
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

  return (
    <section id="restaurants" className="section-padding">
      <div className="container mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="space-y-4 md:space-y-6">
            <div className="inline-block animate-fade-down">
              <span className="inline-flex items-center rounded-full px-3 py-1 text-sm font-medium bg-food-red/10 text-food-red">
                Top Picks
              </span>
            </div>
            <h2 className="text-3xl md:text-4xl font-bold animate-fade-down delay-100">
              Featured Restaurants
            </h2>
            <p className="text-muted-foreground text-lg max-w-xl animate-fade-down delay-200">
              Discover our handpicked selection of the most popular restaurants in your area
            </p>
          </div>
          
          <Link to="/restaurants">
            <Button 
              variant="ghost" 
              className="self-start group animate-fade-left"
            >
              <span>View All Restaurants</span>
              <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Button>
          </Link>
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
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {restaurants.map((restaurant) => (
              <RestaurantCard key={restaurant.id} restaurant={restaurant} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default FeaturedRestaurants;
