'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { chargeeApi, Group, Address, EnergyDataResponse } from '@/lib/chargee-api';
import { format } from 'date-fns';
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

export default function Home() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroupUuid, setSelectedGroupUuid] = useState<string>('');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressUuid, setSelectedAddressUuid] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [energyData, setEnergyData] = useState<EnergyDataResponse | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [marketPrices, setMarketPrices] = useState<any[]>([]);
  const [loadingPrices, setLoadingPrices] = useState(false);

  // Battery simulation state
  const [batteryMode, setBatteryMode] = useState<'none' | 'self-consumption'>('none');
  const [batteryCapacity, setBatteryCapacity] = useState<number>(10); // kWh
  const [batteryPower, setBatteryPower] = useState<number>(5); // kW
  const [minSOC, setMinSOC] = useState<number>(10); // %
  const [maxSOC, setMaxSOC] = useState<number>(90); // %
  const [startSOC, setStartSOC] = useState<number>(50); // %

  const loadGroups = useCallback(async () => {
    try {
      const response = await chargeeApi.getGroups();
      setGroups(response.results);
    } catch (err: any) {
      setError('Failed to load groups. Please try again.');
      console.error(err);
    }
  }, []);

  const handleGroupChange = useCallback(async (groupUuid: string) => {
    setSelectedGroupUuid(groupUuid);
    setSelectedAddressUuid('');
    setAddresses([]);
    setEnergyData(null);

    // Save selected group to localStorage
    if (typeof window !== 'undefined') {
      if (groupUuid) {
        localStorage.setItem('chargee_saved_group_uuid', groupUuid);
      } else {
        localStorage.removeItem('chargee_saved_group_uuid');
      }
      localStorage.removeItem('chargee_saved_address_uuid');
    }

    if (groupUuid) {
      try {
        const response = await chargeeApi.getAddresses(groupUuid);
        setAddresses(response.results);
      } catch (err: any) {
        setError('Failed to load addresses. Please try again.');
        console.error(err);
      }
    }
  }, []);

  useEffect(() => {
    // Load saved credentials and selections from localStorage
    if (typeof window !== 'undefined') {
      const savedEmail = localStorage.getItem('chargee_saved_email');
      const savedPassword = localStorage.getItem('chargee_saved_password');
      const savedGroupUuid = localStorage.getItem('chargee_saved_group_uuid');
      const savedAddressUuid = localStorage.getItem('chargee_saved_address_uuid');

      if (savedEmail) setEmail(savedEmail);
      if (savedPassword) setPassword(savedPassword);
      if (savedGroupUuid) setSelectedGroupUuid(savedGroupUuid);
      if (savedAddressUuid) setSelectedAddressUuid(savedAddressUuid);
    }
  }, []);

  useEffect(() => {
    // Check if user is already authenticated
    if (chargeeApi.isAuthenticated()) {
      setIsAuthenticated(true);
      loadGroups();
    }
  }, [loadGroups]);

  // Load addresses when groups are loaded and we have a saved group selection
  useEffect(() => {
    if (groups.length > 0 && selectedGroupUuid && addresses.length === 0) {
      handleGroupChange(selectedGroupUuid);
    }
  }, [groups, selectedGroupUuid, addresses.length, handleGroupChange]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await chargeeApi.login(email, password);
      setIsAuthenticated(true);
      
      // Save credentials to localStorage
      if (typeof window !== 'undefined') {
        localStorage.setItem('chargee_saved_email', email);
        localStorage.setItem('chargee_saved_password', password);
      }
      
      await loadGroups();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    chargeeApi.clearAccessToken();
    setIsAuthenticated(false);
    setGroups([]);
    setAddresses([]);
    setSelectedGroupUuid('');
    setSelectedAddressUuid('');
    setEnergyData(null);
    
    // Clear saved credentials
    if (typeof window !== 'undefined') {
      localStorage.removeItem('chargee_saved_email');
      localStorage.removeItem('chargee_saved_password');
      localStorage.removeItem('chargee_saved_group_uuid');
      localStorage.removeItem('chargee_saved_address_uuid');
    }
  };

  const handleAddressChange = (addressUuid: string) => {
    setSelectedAddressUuid(addressUuid);
    setEnergyData(null);

    // Save selected address to localStorage
    if (typeof window !== 'undefined') {
      if (addressUuid) {
        localStorage.setItem('chargee_saved_address_uuid', addressUuid);
      } else {
        localStorage.removeItem('chargee_saved_address_uuid');
      }
    }
  };

  const loadMarketPrices = useCallback(async (date: string) => {
    setLoadingPrices(true);
    try {
      const query = `
        query MarketPrices {
          marketPrices(date: "${date}") {
            electricityPrices {
              from
              till
              marketPrice
              marketPriceTax
              sourcingMarkupPrice
              energyTaxPrice
              perUnit
            }
          }
        }
      `;

      const response = await fetch('https://graphql.frankenergie.nl', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query }),
      });

      const result = await response.json();
      
      if (result.data?.marketPrices?.electricityPrices) {
        setMarketPrices(result.data.marketPrices.electricityPrices);
      } else {
        setMarketPrices([]);
      }
    } catch (err: any) {
      console.error('Failed to load market prices:', err);
      setMarketPrices([]);
    } finally {
      setLoadingPrices(false);
    }
  }, []);

  const loadEnergyData = useCallback(async () => {
    if (!selectedAddressUuid || !selectedDate) return;

    setLoadingData(true);
    setError(null);

    try {
      const data = await chargeeApi.getEnergyData(selectedAddressUuid, selectedDate);
      setEnergyData(data);
    } catch (err: any) {
      setError('Failed to load energy data. Please try again.');
      console.error(err);
    } finally {
      setLoadingData(false);
    }
  }, [selectedAddressUuid, selectedDate]);

  useEffect(() => {
    if (selectedAddressUuid && selectedDate) {
      loadEnergyData();
      loadMarketPrices(selectedDate);
    }
  }, [selectedAddressUuid, selectedDate, loadEnergyData, loadMarketPrices]);

  // Prepare chart data - calculate consumption from cumulative meter readings and group by hour
  const rawChartData = useMemo(() => {
    if (!energyData || !Array.isArray(energyData) || energyData.length === 0) {
      return [];
    }

    // First, calculate 15-minute interval consumption values
    const intervalData = energyData.slice(1).map((point, index) => {
      const previousPoint = energyData[index]; // Use original index since we sliced
      
      // Calculate consumption for this 15-minute interval (difference from previous reading)
      const deliveryConsumption = point.delivery - previousPoint.delivery;
      const returnConsumption = point.return - previousPoint.return;
      
      // Net consumption (positive = consuming from grid, negative = exporting to grid)
      const netConsumption = deliveryConsumption - returnConsumption;

      return {
        timestamp: point.time,
        delivery: Math.max(0, deliveryConsumption), // Ensure non-negative
        return: Math.max(0, returnConsumption), // Ensure non-negative
        net: netConsumption,
      };
    });

    // Group by hour and sum the values
    const hourlyData = new Map<string, { delivery: number; return: number; net: number }>();

    intervalData.forEach((point) => {
      const date = new Date(point.timestamp);
      const hourKey = format(date, 'HH:00'); // Format as "00:00", "01:00", etc.
      
      if (!hourlyData.has(hourKey)) {
        hourlyData.set(hourKey, { delivery: 0, return: 0, net: 0 });
      }
      
      const hourData = hourlyData.get(hourKey)!;
      hourData.delivery += point.delivery;
      hourData.return += point.return;
      hourData.net += point.net;
    });

    // Convert to array and sort by hour
    return Array.from(hourlyData.entries())
      .map(([time, data]) => ({
        time,
        delivery: data.delivery,
        return: data.return,
        net: data.net,
      }))
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [energyData]);

  // Match market prices to hourly data
  const chartDataWithPrices = useMemo(() => {
    if (rawChartData.length === 0 || marketPrices.length === 0) {
      return rawChartData;
    }

    return rawChartData.map((hour) => {
      // Find matching price for this hour
      // Prices are in ISO format with timezone, hours are in "HH:00" format
      const hourDate = new Date(`${selectedDate}T${hour.time}:00`);
      
      const matchingPrice = marketPrices.find((price: any) => {
        const priceFrom = new Date(price.from);
        const priceTill = new Date(price.till);
        return hourDate >= priceFrom && hourDate < priceTill;
      });

      if (matchingPrice) {
        // Calculate total price per kWh (all components included)
        const totalPricePerKWh = 
          matchingPrice.marketPrice +
          matchingPrice.marketPriceTax +
          matchingPrice.sourcingMarkupPrice +
          matchingPrice.energyTaxPrice;

        // Calculate cost for this hour (only for positive consumption)
        const cost = hour.net > 0 ? hour.net * totalPricePerKWh : 0;
        // Calculate earnings for export (negative consumption)
        const earnings = hour.net < 0 ? Math.abs(hour.net) * totalPricePerKWh : 0;

        return {
          ...hour,
          pricePerKWh: totalPricePerKWh,
          cost,
          earnings,
        };
      }

      return hour;
    });
  }, [rawChartData, marketPrices, selectedDate]);

  // Battery simulation function
  const simulateBattery = useMemo(() => {
    if (batteryMode === 'none' || chartDataWithPrices.length === 0) {
      return null;
    }

    const minSOCkWh = (batteryCapacity * minSOC) / 100;
    const maxSOCkWh = (batteryCapacity * maxSOC) / 100;
    let currentSOC = (batteryCapacity * startSOC) / 100; // Start with initial SOC in kWh
    const maxChargePower = batteryPower; // kW
    const maxDischargePower = batteryPower; // kW

    const simulatedData = chartDataWithPrices.map((hour) => {
      const netConsumption = hour.net; // kWh for this hour
      let newSOC = currentSOC;
      let simulatedNet = netConsumption;
      let simulatedCost = hour.cost || 0;
      let simulatedEarnings = hour.earnings || 0;

      if (batteryMode === 'self-consumption') {
        // When consuming from grid (positive net), try to discharge battery
        if (netConsumption > 0) {
          const maxDischarge = Math.min(maxDischargePower, currentSOC - minSOCkWh);
          const actualDischarge = Math.min(maxDischarge, netConsumption);
          newSOC = currentSOC - actualDischarge;
          simulatedNet = netConsumption - actualDischarge;
          
          // Recalculate cost with reduced consumption
          if (hour.pricePerKWh) {
            simulatedCost = simulatedNet > 0 ? simulatedNet * hour.pricePerKWh : 0;
          }
        }
        // When exporting to grid (negative net), try to charge battery
        else if (netConsumption < 0) {
          const exportAmount = Math.abs(netConsumption);
          const maxCharge = Math.min(maxChargePower, maxSOCkWh - currentSOC);
          const actualCharge = Math.min(maxCharge, exportAmount);
          newSOC = currentSOC + actualCharge;
          simulatedNet = -(exportAmount - actualCharge); // Remaining export after charging
          
          // Recalculate earnings with reduced export
          if (hour.pricePerKWh) {
            simulatedEarnings = simulatedNet < 0 ? Math.abs(simulatedNet) * hour.pricePerKWh : 0;
          }
        }
      }

      // Ensure SOC stays within bounds
      newSOC = Math.max(minSOCkWh, Math.min(maxSOCkWh, newSOC));
      currentSOC = newSOC;

      return {
        ...hour,
        net: simulatedNet,
        batterySOC: (currentSOC / batteryCapacity) * 100,
        cost: simulatedCost,
        earnings: simulatedEarnings,
      };
    });

    return simulatedData;
  }, [chartDataWithPrices, batteryMode, batteryCapacity, batteryPower, minSOC, maxSOC, startSOC]);

  // Use simulated data if battery simulation is enabled, otherwise use data with prices
  const chartData = useMemo(() => {
    return simulateBattery || chartDataWithPrices;
  }, [simulateBattery, chartDataWithPrices]);

  // Calculate daily totals for summary
  const dailyTotals = useMemo(() => {
    if (chartData.length === 0) return null;

    const totals = chartData.reduce(
      (acc, point) => ({
        delivery: acc.delivery + point.delivery,
        return: acc.return + point.return,
        net: acc.net + point.net,
        cost: acc.cost + (point.cost || 0),
        earnings: acc.earnings + (point.earnings || 0),
      }),
      { delivery: 0, return: 0, net: 0, cost: 0, earnings: 0 }
    );

    return totals;
  }, [chartData]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="max-w-md w-full space-y-8 p-8 bg-white rounded-lg shadow-md">
          <div>
            <h2 className="text-center text-3xl font-extrabold text-gray-900">
              Chargee Battery Reporter
            </h2>
            <p className="mt-2 text-center text-sm text-gray-600">
              Sign in to access your energy data
            </p>
          </div>
          <form className="mt-8 space-y-6" onSubmit={handleLogin}>
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
                {error}
              </div>
            )}
            <div className="rounded-md shadow-sm -space-y-px">
              <div>
                <label htmlFor="email" className="sr-only">
                  Email address
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-t-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 focus:z-10 sm:text-sm"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="password" className="sr-only">
                  Password
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-b-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 focus:z-10 sm:text-sm"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            <div>
              <button
                type="submit"
                disabled={loading}
                className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Signing in...' : 'Sign in'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <h1 className="text-2xl font-bold text-gray-900">Chargee Battery Reporter</h1>
            <button
              onClick={handleLogout}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
            >
              Logout
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
            {error}
          </div>
        )}

        <div className="bg-white shadow rounded-lg p-6 space-y-6">
          {/* Group Selection */}
          <div>
            <label htmlFor="group" className="block text-sm font-medium text-gray-700 mb-2">
              Select Group
            </label>
            <select
              id="group"
              value={selectedGroupUuid}
              onChange={(e) => handleGroupChange(e.target.value)}
              className="block w-full px-3 py-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
            >
              <option value="">-- Select a group --</option>
              {groups.map((group) => (
                <option key={group.uuid} value={group.uuid}>
                  {group.name} ({group.key})
                </option>
              ))}
            </select>
          </div>

          {/* Address Selection */}
          {addresses.length > 0 && (
            <div>
              <label htmlFor="address" className="block text-sm font-medium text-gray-700 mb-2">
                Select Address
              </label>
              <select
                id="address"
                value={selectedAddressUuid}
                onChange={(e) => handleAddressChange(e.target.value)}
                className="block w-full px-3 py-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
              >
                <option value="">-- Select an address --</option>
                {addresses.map((address) => (
                  <option key={address.uuid} value={address.uuid}>
                    {address.sparky.serialNumber} / {address.sparky.boxCode}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Date Selection */}
          {selectedAddressUuid && (
            <div>
              <label htmlFor="date" className="block text-sm font-medium text-gray-700 mb-2">
                Select Date
              </label>
              <input
                type="date"
                id="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="block w-full px-3 py-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
              />
            </div>
          )}

          {/* Battery Simulation Settings */}
          {selectedAddressUuid && (
            <div className="border-t pt-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Battery Simulation</h3>
              
              {/* Battery Mode Selection */}
              <div className="mb-4">
                <label htmlFor="batteryMode" className="block text-sm font-medium text-gray-700 mb-2">
                  Simulation Mode
                </label>
                <select
                  id="batteryMode"
                  value={batteryMode}
                  onChange={(e) => setBatteryMode(e.target.value as 'none' | 'self-consumption')}
                  className="block w-full px-3 py-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                >
                  <option value="none">No Battery Simulation</option>
                  <option value="self-consumption">Self-Consumption Mode</option>
                </select>
              </div>

              {/* Battery Configuration */}
              {batteryMode !== 'none' && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                  <div>
                    <label htmlFor="batteryCapacity" className="block text-sm font-medium text-gray-700 mb-2">
                      Battery Capacity (kWh)
                    </label>
                    <input
                      type="number"
                      id="batteryCapacity"
                      min="0.1"
                      step="0.1"
                      value={batteryCapacity}
                      onChange={(e) => setBatteryCapacity(parseFloat(e.target.value) || 0)}
                      className="block w-full px-3 py-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="batteryPower" className="block text-sm font-medium text-gray-700 mb-2">
                      Battery Power (kW)
                    </label>
                    <input
                      type="number"
                      id="batteryPower"
                      min="0.1"
                      step="0.1"
                      value={batteryPower}
                      onChange={(e) => setBatteryPower(parseFloat(e.target.value) || 0)}
                      className="block w-full px-3 py-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="minSOC" className="block text-sm font-medium text-gray-700 mb-2">
                      Min SOC (%)
                    </label>
                    <input
                      type="number"
                      id="minSOC"
                      min="0"
                      max="100"
                      step="1"
                      value={minSOC}
                      onChange={(e) => setMinSOC(parseInt(e.target.value) || 0)}
                      className="block w-full px-3 py-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="maxSOC" className="block text-sm font-medium text-gray-700 mb-2">
                      Max SOC (%)
                    </label>
                    <input
                      type="number"
                      id="maxSOC"
                      min="0"
                      max="100"
                      step="1"
                      value={maxSOC}
                      onChange={(e) => setMaxSOC(parseInt(e.target.value) || 0)}
                      className="block w-full px-3 py-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="startSOC" className="block text-sm font-medium text-gray-700 mb-2">
                      Start SOC (%)
                    </label>
                    <input
                      type="number"
                      id="startSOC"
                      min="0"
                      max="100"
                      step="1"
                      value={startSOC}
                      onChange={(e) => setStartSOC(parseInt(e.target.value) || 0)}
                      className="block w-full px-3 py-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Energy Data Graph */}
          {selectedAddressUuid && (
            <div className="mt-8">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">
                Net Energy Consumption (Hourly)
                {batteryMode !== 'none' && (
                  <span className="text-sm font-normal text-gray-500 ml-2">
                    - Battery Simulation Active
                  </span>
                )}
              </h2>
              
              {/* Daily Summary */}
              {dailyTotals && (
                <div className="mb-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                  <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                    <div className="text-sm text-red-600 font-medium">Total Delivery</div>
                    <div className="text-2xl font-bold text-red-900">{dailyTotals.delivery.toFixed(3)} kWh</div>
                    <div className="text-xs text-red-500 mt-1">Energy consumed from grid</div>
                  </div>
                  <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                    <div className="text-sm text-green-600 font-medium">Total Return</div>
                    <div className="text-2xl font-bold text-green-900">{dailyTotals.return.toFixed(3)} kWh</div>
                    <div className="text-xs text-green-500 mt-1">Energy exported to grid</div>
                  </div>
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <div className="text-sm text-blue-600 font-medium">Net Consumption</div>
                    <div className="text-2xl font-bold text-blue-900">{dailyTotals.net.toFixed(3)} kWh</div>
                    <div className="text-xs text-blue-500 mt-1">
                      {dailyTotals.net >= 0 ? 'Net consumption' : 'Net export'}
                    </div>
                  </div>
                  {dailyTotals.cost > 0 && (
                    <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                      <div className="text-sm text-orange-600 font-medium">Total Cost</div>
                      <div className="text-2xl font-bold text-orange-900">€{dailyTotals.cost.toFixed(2)}</div>
                      <div className="text-xs text-orange-500 mt-1">Energy costs</div>
                    </div>
                  )}
                  {dailyTotals.earnings > 0 && (
                    <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                      <div className="text-sm text-purple-600 font-medium">Total Earnings</div>
                      <div className="text-2xl font-bold text-purple-900">€{dailyTotals.earnings.toFixed(2)}</div>
                      <div className="text-xs text-purple-500 mt-1">Energy export earnings</div>
                    </div>
                  )}
                  {(dailyTotals.cost > 0 || dailyTotals.earnings > 0) && (
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                      <div className="text-sm text-gray-600 font-medium">Net Cost</div>
                      <div className={`text-2xl font-bold ${dailyTotals.cost - dailyTotals.earnings >= 0 ? 'text-gray-900' : 'text-green-600'}`}>
                        €{(dailyTotals.cost - dailyTotals.earnings).toFixed(2)}
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        {dailyTotals.cost - dailyTotals.earnings >= 0 ? 'Total cost' : 'Net savings'}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {loadingData ? (
                <div className="flex items-center justify-center h-64">
                  <div className="text-gray-500">Loading energy data...</div>
                </div>
              ) : chartData.length > 0 ? (
                <div className="w-full h-96">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis 
                        dataKey="time" 
                        angle={-45}
                        textAnchor="end"
                        height={80}
                      />
                      <YAxis 
                        yAxisId="left"
                        label={{ value: 'kWh', angle: -90, position: 'insideLeft' }} 
                      />
                      {batteryMode !== 'none' && (
                        <YAxis 
                          yAxisId="right"
                          orientation="right"
                          label={{ value: 'SOC %', angle: 90, position: 'insideRight' }}
                          domain={[0, 100]}
                        />
                      )}
                      <Tooltip 
                        formatter={(value: number, name: string, props: any) => {
                          if (name === 'Battery SOC') {
                            return `${value.toFixed(1)}%`;
                          }
                          if (name === 'Net Consumption') {
                            const payload = props?.payload;
                            if (payload?.pricePerKWh) {
                              return [
                                `${value >= 0 ? '+' : ''}${value.toFixed(3)} kWh | €${payload.pricePerKWh.toFixed(4)}/kWh`,
                                name
                              ];
                            }
                          }
                          return `${value >= 0 ? '+' : ''}${value.toFixed(3)} kWh`;
                        }}
                        labelFormatter={(label) => `Time: ${label}`}
                      />
                      <Legend />
                      <Bar 
                        yAxisId="left"
                        dataKey="net" 
                        fill="#3b82f6" 
                        name="Net Consumption"
                      />
                      {batteryMode !== 'none' && simulateBattery && (
                        <Line 
                          yAxisId="right"
                          type="linear"
                          dataKey="batterySOC" 
                          stroke="#f59e0b" 
                          strokeWidth={2}
                          name="Battery SOC"
                          dot={false}
                        />
                      )}
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500">
                  No energy data available for the selected date.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

