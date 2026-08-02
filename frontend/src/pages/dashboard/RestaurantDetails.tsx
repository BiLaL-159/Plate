
import React, { useEffect, useState } from 'react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Save, Plus, Trash, Pencil, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiPost, apiPatch, apiDelete } from '@/lib/api';
import AddressFields, { AddressValue, EMPTY_ADDRESS } from '@/components/forms/AddressFields';

interface MenuItem {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string;
  priceCents: number;
  isAvailable: boolean;
}

interface MenuCategory {
  id: string;
  name: string;
  description?: string;
  items: MenuItem[];
}

interface RestaurantRecord {
  id: string;
  name: string;
  cuisine: string;
  description?: string;
  imageUrl?: string;
  address: AddressValue;
  priceRange: string;
  deliveryEstimateMinutes: { min: number; max: number };
  menu: MenuCategory[];
}

interface RestaurantForm {
  name: string;
  cuisine: string;
  description: string;
  imageUrl: string;
  priceRange: string;
  deliveryMin: string;
  deliveryMax: string;
  address: AddressValue;
}

const EMPTY_FORM: RestaurantForm = {
  name: '',
  cuisine: '',
  description: '',
  imageUrl: '',
  priceRange: '$$',
  deliveryMin: '20',
  deliveryMax: '40',
  address: EMPTY_ADDRESS,
};

function toForm(restaurant: RestaurantRecord): RestaurantForm {
  return {
    name: restaurant.name,
    cuisine: restaurant.cuisine,
    description: restaurant.description || '',
    imageUrl: restaurant.imageUrl || '',
    priceRange: restaurant.priceRange,
    deliveryMin: String(restaurant.deliveryEstimateMinutes?.min ?? 20),
    deliveryMax: String(restaurant.deliveryEstimateMinutes?.max ?? 40),
    address: restaurant.address || EMPTY_ADDRESS,
  };
}

const RestaurantDetails = () => {
  const [restaurant, setRestaurant] = useState<RestaurantRecord | null>(null);
  const [form, setForm] = useState<RestaurantForm>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [newCategoryName, setNewCategoryName] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState('');

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemDescription, setItemDescription] = useState('');

  const loadRestaurant = async () => {
    try {
      const response = await apiGet<{ restaurant: RestaurantRecord | null }>('/api/restaurants/mine');
      setRestaurant(response.restaurant);
      setForm(response.restaurant ? toForm(response.restaurant) : EMPTY_FORM);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to load restaurant');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRestaurant();
  }, []);

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const saveRestaurant = async () => {
    if (!form.name || !form.cuisine) {
      toast.error('Restaurant name and cuisine are required');
      return;
    }

    const deliveryMin = Number.parseInt(form.deliveryMin, 10);
    const deliveryMax = Number.parseInt(form.deliveryMax, 10);

    const payload = {
      name: form.name,
      cuisine: form.cuisine,
      description: form.description,
      imageUrl: form.imageUrl,
      priceRange: form.priceRange,
      address: form.address,
      deliveryEstimateMinutes: {
        min: Number.isNaN(deliveryMin) ? 20 : deliveryMin,
        max: Number.isNaN(deliveryMax) ? 40 : deliveryMax,
      },
    };

    setSaving(true);
    try {
      if (restaurant) {
        await apiPatch(`/api/restaurants/${restaurant.id}`, payload);
      } else {
        await apiPost('/api/restaurants', { ...payload, status: 'active' });
      }
      toast.success('Restaurant saved successfully');
      await loadRestaurant();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error saving restaurant');
    } finally {
      setSaving(false);
    }
  };

  const addCategory = async () => {
    if (!restaurant || !newCategoryName) return;

    try {
      await apiPost('/api/menus', {
        restaurantId: restaurant.id,
        name: newCategoryName,
        items: [],
      });
      setNewCategoryName('');
      await loadRestaurant();
      toast.success('Category added');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error adding category');
    }
  };

  const startEditingCategory = (category: MenuCategory) => {
    setEditingCategoryId(category.id);
    setEditingCategoryName(category.name);
  };

  const saveCategory = async () => {
    if (!restaurant || !editingCategoryId) return;

    try {
      await apiPatch(`/api/menus/${restaurant.id}/categories/${editingCategoryId}`, {
        name: editingCategoryName,
      });
      setEditingCategoryId(null);
      await loadRestaurant();
      toast.success('Category updated');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error updating category');
    }
  };

  const removeCategory = async (categoryId: string) => {
    if (!restaurant) return;

    try {
      await apiDelete(`/api/menus/${restaurant.id}/categories/${categoryId}`);
      if (selectedCategoryId === categoryId) {
        setSelectedCategoryId(null);
      }
      await loadRestaurant();
      toast.success('Category removed');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error removing category');
    }
  };

  const resetItemForm = () => {
    setEditingItemId(null);
    setItemName('');
    setItemPrice('');
    setItemDescription('');
  };

  const startEditingItem = (item: MenuItem) => {
    setEditingItemId(item.id);
    setItemName(item.name);
    setItemPrice((item.priceCents / 100).toFixed(2));
    setItemDescription(item.description || '');
  };

  const submitItem = async () => {
    if (!restaurant || !selectedCategoryId || !itemName || !itemPrice) return;

    const price = Number.parseFloat(itemPrice);
    if (Number.isNaN(price)) {
      toast.error('Please enter a valid price');
      return;
    }

    const payload = {
      name: itemName,
      description: itemDescription,
      priceCents: Math.round(price * 100),
    };

    try {
      if (editingItemId) {
        await apiPatch(
          `/api/menus/${restaurant.id}/categories/${selectedCategoryId}/items/${editingItemId}`,
          payload
        );
        toast.success('Item updated');
      } else {
        await apiPost(`/api/menus/${restaurant.id}/categories/${selectedCategoryId}/items`, payload);
        toast.success('Item added');
      }
      resetItemForm();
      await loadRestaurant();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error saving item');
    }
  };

  const removeItem = async (categoryId: string, itemId: string) => {
    if (!restaurant) return;

    try {
      await apiDelete(`/api/menus/${restaurant.id}/categories/${categoryId}/items/${itemId}`);
      await loadRestaurant();
      toast.success('Item removed');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error removing item');
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <p className="text-muted-foreground">Loading restaurant...</p>
      </DashboardLayout>
    );
  }

  const selectedCategory = restaurant?.menu.find((category) => category.id === selectedCategoryId);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Restaurant Details</h1>
          <p className="text-muted-foreground">Manage your restaurant information and menu</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Basic Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="name">Restaurant Name</Label>
                <Input
                  id="name"
                  name="name"
                  value={form.name}
                  onChange={handleFormChange}
                  placeholder="Enter restaurant name"
                />
              </div>

              <div>
                <Label htmlFor="cuisine">Cuisine Type</Label>
                <Input
                  id="cuisine"
                  name="cuisine"
                  value={form.cuisine}
                  onChange={handleFormChange}
                  placeholder="e.g. Italian, Mexican, Asian"
                />
              </div>

              <div>
                <Label htmlFor="priceRange">Price Range</Label>
                <select
                  id="priceRange"
                  name="priceRange"
                  value={form.priceRange}
                  onChange={(e) => setForm((prev) => ({ ...prev, priceRange: e.target.value }))}
                  className="w-full p-2 border rounded-md"
                >
                  <option value="$">$ (Budget)</option>
                  <option value="$$">$$ (Moderate)</option>
                  <option value="$$$">$$$ (Upscale)</option>
                  <option value="$$$$">$$$$ (Fine Dining)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="deliveryMin">Min Delivery (min)</Label>
                  <Input
                    id="deliveryMin"
                    name="deliveryMin"
                    type="number"
                    value={form.deliveryMin}
                    onChange={handleFormChange}
                  />
                </div>
                <div>
                  <Label htmlFor="deliveryMax">Max Delivery (min)</Label>
                  <Input
                    id="deliveryMax"
                    name="deliveryMax"
                    type="number"
                    value={form.deliveryMax}
                    onChange={handleFormChange}
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <Label htmlFor="imageUrl">Cover Image URL</Label>
                <Input
                  id="imageUrl"
                  name="imageUrl"
                  value={form.imageUrl}
                  onChange={handleFormChange}
                  placeholder="Image URL"
                />
              </div>

              <div className="md:col-span-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  name="description"
                  value={form.description}
                  onChange={handleFormChange}
                  placeholder="Short description of your restaurant"
                  rows={4}
                />
              </div>
            </div>

            <div>
              <Label className="mb-2 block">Address</Label>
              <AddressFields
                value={form.address}
                onChange={(address) => setForm((prev) => ({ ...prev, address }))}
                idPrefix="restaurant-address"
              />
            </div>

            <div className="flex justify-end">
              <Button size="lg" onClick={saveRestaurant} disabled={saving}>
                <Save className="h-4 w-4 mr-2" />
                {saving ? 'Saving...' : 'Save Restaurant'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {restaurant ? (
          <Card>
            <CardHeader>
              <CardTitle>Menu Management</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex gap-2">
                <div className="flex-1">
                  <Label htmlFor="newCategory">Add Menu Category</Label>
                  <div className="flex gap-2 mt-1">
                    <Input
                      id="newCategory"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="e.g. Appetizers, Main Course, Desserts"
                    />
                    <Button onClick={addCategory} className="shrink-0">
                      <Plus className="h-4 w-4 mr-1" />
                      Add
                    </Button>
                  </div>
                </div>
              </div>

              {restaurant.menu.length > 0 && (
                <div className="space-y-4">
                  <Label>Menu Categories</Label>
                  <div className="flex flex-wrap gap-2">
                    {restaurant.menu.map((category) =>
                      editingCategoryId === category.id ? (
                        <div key={category.id} className="flex items-center gap-2">
                          <Input
                            value={editingCategoryName}
                            onChange={(e) => setEditingCategoryName(e.target.value)}
                            className="h-8 w-40"
                          />
                          <Button size="sm" onClick={saveCategory}>
                            <Save className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditingCategoryId(null)}>
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <div
                          key={category.id}
                          className={`flex items-center gap-2 px-3 py-1.5 rounded-full border ${
                            selectedCategoryId === category.id ? 'bg-primary text-primary-foreground' : 'bg-muted'
                          }`}
                        >
                          <span onClick={() => setSelectedCategoryId(category.id)} className="cursor-pointer">
                            {category.name} ({category.items.length})
                          </span>
                          <button onClick={() => startEditingCategory(category)} className="hover:opacity-70">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => removeCategory(category.id)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}

              {selectedCategory && (
                <div className="mt-6 border rounded-md p-4">
                  <h3 className="font-medium mb-4">
                    {editingItemId ? 'Edit item in' : 'Add item to'} {selectedCategory.name}
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="itemName">Item Name</Label>
                      <Input
                        id="itemName"
                        value={itemName}
                        onChange={(e) => setItemName(e.target.value)}
                        placeholder="Item name"
                      />
                    </div>

                    <div>
                      <Label htmlFor="itemPrice">Price ($)</Label>
                      <Input
                        id="itemPrice"
                        value={itemPrice}
                        onChange={(e) => setItemPrice(e.target.value)}
                        placeholder="9.99"
                        type="number"
                        step="0.01"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <Label htmlFor="itemDescription">Description</Label>
                      <Textarea
                        id="itemDescription"
                        value={itemDescription}
                        onChange={(e) => setItemDescription(e.target.value)}
                        placeholder="Short description of the item"
                        rows={2}
                      />
                    </div>

                    <div className="md:col-span-2 flex gap-2">
                      <Button onClick={submitItem} className="flex-1">
                        <Plus className="h-4 w-4 mr-1" />
                        {editingItemId ? 'Save Item' : 'Add Menu Item'}
                      </Button>
                      {editingItemId && (
                        <Button variant="outline" onClick={resetItemForm}>
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>

                  {selectedCategory.items.length > 0 && (
                    <div className="mt-4">
                      <h4 className="font-medium mb-2">Current Items</h4>
                      <div className="space-y-2">
                        {selectedCategory.items.map((item) => (
                          <div key={item.id} className="flex justify-between items-center p-3 bg-muted rounded-md">
                            <div>
                              <div className="font-medium">{item.name}</div>
                              <div className="text-sm text-muted-foreground">{item.description}</div>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-semibold">${(item.priceCents / 100).toFixed(2)}</span>
                              <button onClick={() => startEditingItem(item)} className="hover:opacity-70">
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => removeItem(selectedCategory.id, item.id)}
                                className="text-red-500 hover:text-red-700"
                              >
                                <Trash className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="py-8 text-center text-muted-foreground">
              Save your restaurant's basic information above to start building a menu.
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
};

export default RestaurantDetails;
