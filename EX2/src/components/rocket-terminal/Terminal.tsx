'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useToast } from "@/hooks/use-toast";
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';

// Constants
const PRE_LAUNCH_CHECKS = [
  "Telemetry Systems", "Propulsion Systems", "Guidance & Navigation",
  "Structural Integrity", "Life Support", "Communications"
];
const ORBIT_ALTITUDE = 200; // km
const ORBIT_SPEED = 7.8; // km/s
const INITIAL_FUEL = 100; // The base fuel amount
const MAX_FUEL = 500; // Let's define a new max fuel capacity
const STAGE_SEPARATION_TIMES = [120, 240];

// Types
export type Check = { name: string; status: 'Pending' | 'Checking' | 'Go' | 'No Go' };
export type EventLog = { time: number; message: string; type: 'INFO' | 'SUCCESS' | 'FAILURE' };
export type MissionStatus = 'Pending' | 'Pre-Launch' | 'In-Flight' | 'Success' | 'Failure';
export type SimulationState = {
  time: number;
  altitude: number;
  speed: number;
  fuel: number;
  stage: number;
};

const INITIAL_SIMULATION_STATE: SimulationState = {
  time: 0,
  altitude: 0,
  speed: 0,
  fuel: INITIAL_FUEL,
  stage: 1,
};

function useInterval(callback: () => void, delay: number | null) {
  const savedCallback = useRef<() => void>();

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    function tick() {
      if (savedCallback.current) {
        savedCallback.current();
      }
    }
    if (delay !== null) {
      const id = setInterval(tick, delay);
      return () => clearInterval(id);
    }
  }, [delay]);
}

export function Terminal() {
  const { toast } = useToast();
  const [checks, setChecks] = useState<Check[]>(PRE_LAUNCH_CHECKS.map(name => ({ name, status: 'Pending' })));
  const [isChecking, setIsChecking] = useState(false);
  const [isLaunchEnabled, setIsLaunchEnabled] = useState(false);
  const [missionStatus, setMissionStatus] = useState<MissionStatus>('Pending');
  const [simulation, setSimulation] = useState<SimulationState>(INITIAL_SIMULATION_STATE);
  const [events, setEvents] = useState<EventLog[]>([]);
  const [fastForwardSeconds, setFastForwardSeconds] = useState(10);
  const [customFuelAmount, setCustomFuelAmount] = useState(50);
  const eventsLogRef = useRef<HTMLDivElement>(null);


  const addEvent = useCallback((message: string, type: EventLog['type'] = 'INFO') => {
    setEvents(prev => [...prev, { time: Math.round(simulation.time), message, type }]);
  }, [simulation.time]);

  const updateSimulationStep = useCallback((isFastForward: boolean = false) => {
    let tempSim: SimulationState = {...simulation};
    let localEvents: Omit<EventLog, 'time'>[] = [];

    function updateSingleStep(sim: SimulationState): SimulationState {
      if (sim.fuel <= 0 && missionStatus === 'In-Flight') {
        if (!isFastForward) {
          setMissionStatus('Failure');
          addEvent('Critical Error: Fuel depleted before reaching orbit.', 'FAILURE');
        } else {
          localEvents.push({message: 'Critical Error: Fuel depleted before reaching orbit.', type: 'FAILURE'});
        }
        return sim;
      }

      if (missionStatus !== 'In-Flight') return sim;

      const time = sim.time + 1;
      const fuelConsumption = 0.2 + (sim.stage * 0.1);
      const newFuel = sim.fuel - fuelConsumption;
      
      const acceleration = 0.01 * sim.stage * (1 + sim.altitude/ORBIT_ALTITUDE * 0.5);
      const newSpeed = sim.speed + acceleration;
      const newAltitude = sim.altitude + newSpeed / 20;

      let newStage = sim.stage;
      let fuel = newFuel;

      if (STAGE_SEPARATION_TIMES.includes(time)) {
          newStage = sim.stage + 1;
          const message = `Stage ${sim.stage} separation confirmed. Stage ${newStage} engine ignition.`;
          if (!isFastForward) addEvent(message);
          else localEvents.push({message, type: 'INFO'});
      }

      const updatedSim: SimulationState = { time, altitude: newAltitude, speed: newSpeed, fuel, stage: newStage };

      if (updatedSim.altitude >= ORBIT_ALTITUDE && updatedSim.speed >= ORBIT_SPEED) {
        const successMessage = `Orbit achieved at T+${time}s. Altitude: ${updatedSim.altitude.toFixed(2)}km. Mission Success!`;
        if (!isFastForward) {
          setMissionStatus('Success');
          addEvent(successMessage, 'SUCCESS');
        } else {
          localEvents.push({message: successMessage, type: 'SUCCESS'});
        }
      }
      return updatedSim;
    }

    if (isFastForward) {
        const simSteps = fastForwardSeconds;
        for (let i = 0; i < simSteps; i++) {
            tempSim = updateSingleStep(tempSim);
            if (tempSim.fuel <= 0 || (tempSim.altitude >= ORBIT_ALTITUDE && tempSim.speed >= ORBIT_SPEED)) {
              if (tempSim.fuel <= 0) setMissionStatus('Failure');
              if (tempSim.altitude >= ORBIT_ALTITUDE && tempSim.speed >= ORBIT_SPEED) setMissionStatus('Success');
              break;
            }
        }
        setSimulation(tempSim);
        setEvents(prev => [...prev, ...localEvents.map(e => ({...e, time: Math.round(tempSim.time)}))]);

    } else {
      setSimulation(updateSingleStep(simulation));
    }

  }, [addEvent, missionStatus, simulation, fastForwardSeconds]);


  useInterval(
    () => updateSimulationStep(false),
    missionStatus === 'In-Flight' ? 100 : null // Faster simulation
  );

  useEffect(() => {
    if (eventsLogRef.current) {
        eventsLogRef.current.scrollTop = eventsLogRef.current.scrollHeight;
    }
  }, [events]);

  const handleStartChecks = async () => {
    setIsChecking(true);
    setMissionStatus('Pre-Launch');
    addEvent('Beginning pre-launch system checks.');
    setIsLaunchEnabled(false);
    
    const newChecks = PRE_LAUNCH_CHECKS.map(name => ({ name, status: 'Pending' as const }));
    setChecks(newChecks);

    let allChecksPassed = true;
    for (let i = 0; i < PRE_LAUNCH_CHECKS.length; i++) {
        await new Promise(res => setTimeout(res, 200)); 
        setChecks(prev => {
            const updated = [...prev];
            updated[i].status = 'Checking';
            return updated;
        });
      
        await new Promise(res => setTimeout(res, 300));
      
        const isSuccess = Math.random() > 0.05; // 5% chance of failure
        
        setChecks(prev => {
            const updated = [...prev];
            updated[i].status = isSuccess ? 'Go' : 'No Go';
            return updated;
        });

        if (!isSuccess) {
            addEvent(`Check failed: ${PRE_LAUNCH_CHECKS[i]}. Mission scrubbed.`, 'FAILURE');
            toast({
              title: "Pre-Launch Check Failed",
              description: `${PRE_LAUNCH_CHECKS[i]} reported a "No Go" status.`,
              variant: "destructive",
            });
            allChecksPassed = false;
            break; 
        } else {
             addEvent(`Check passed: ${PRE_LAUNCH_CHECKS[i]} is nominal.`, 'INFO');
        }
    }

    if (allChecksPassed) {
        addEvent('All systems nominal. Ready for launch.', 'SUCCESS');
        setIsLaunchEnabled(true);
    }
    
    setIsChecking(false);
  };

  const handleLaunch = () => {
    if (!isLaunchEnabled) return;
    setMissionStatus('In-Flight');
    setIsLaunchEnabled(false);
    addEvent('T-0: Main engine start. We have liftoff!');
  };

  const handleFastForward = () => {
      if (missionStatus !== 'In-Flight') return;
      addEvent(`Engaging warp drive. Fast-forwarding ${fastForwardSeconds} seconds.`);
      updateSimulationStep(true);
  };
  
  const handleReset = () => {
    setMissionStatus('Pending');
    setSimulation(INITIAL_SIMULATION_STATE);
    setChecks(PRE_LAUNCH_CHECKS.map(name => ({ name, status: 'Pending' })));
    setEvents([]);
    setIsLaunchEnabled(false);
    setIsChecking(false);
    addEvent('Terminal reset. Ready for new mission sequence.');
  };

  const handleAddFuel = () => {
    if (missionStatus === 'In-Flight' || missionStatus === 'Success') {
      addEvent('Cannot add fuel during or after launch.', 'FAILURE');
      return;
    }
    const amountToAdd = Number(customFuelAmount);
    if (isNaN(amountToAdd) || amountToAdd <= 0) {
      addEvent('Invalid fuel amount.', 'FAILURE');
      return;
    }
    const newFuel = simulation.fuel + amountToAdd;
    setSimulation(prev => ({ ...prev, fuel: newFuel }));
    addEvent(`Added ${amountToAdd} units of fuel. Current fuel: ${newFuel.toFixed(1)} units`, 'INFO');
  }

  const getFuelPercentage = () => {
    return Math.min(100, (simulation.fuel / MAX_FUEL) * 100);
  }

  return (
    <div className="space-y-6 font-mono">
      <div className="space-y-4">
        <h2 className="text-xl font-bold">Controls</h2>
        <div className="flex flex-wrap gap-2 items-start">
            <Button onClick={handleStartChecks} disabled={isChecking || missionStatus === 'In-Flight' || missionStatus === 'Success'}>
                {isChecking ? "Running Checks..." : "1. Start Checks"}
            </Button>
            <Button onClick={handleLaunch} disabled={!isLaunchEnabled || missionStatus === 'In-Flight'} variant={isLaunchEnabled ? "default" : "secondary"}>
                2. Launch
            </Button>
            <Button onClick={handleReset} variant="destructive">
              Reset
            </Button>
        </div>
        <div className="flex flex-wrap gap-4 items-end">
            <div className="flex flex-col gap-2">
                <Label htmlFor='fast-forward-input'>Fast Forward (s)</Label>
                <Input id='fast-forward-input' type="number" value={fastForwardSeconds} onChange={e => setFastForwardSeconds(Math.max(1, Number(e.target.value)))} className="w-32" />
            </div>
            <Button onClick={handleFastForward} disabled={missionStatus !== 'In-Flight'} variant="secondary">
                Warp
            </Button>
        </div>
        <div className="flex flex-wrap gap-4 items-end">
            <div className="flex flex-col gap-2">
              <Label htmlFor='fuel-input'>Add Fuel (units)</Label>
              <Input id='fuel-input' type="number" value={customFuelAmount} onChange={e => setCustomFuelAmount(Number(e.target.value))} className="w-32" />
            </div>
            <Button onClick={handleAddFuel} disabled={missionStatus === 'In-Flight' || missionStatus === 'Success'} variant="secondary">
                Add Fuel
            </Button>
        </div>
      </div>
      
      <Separator />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <h2 className="text-xl font-bold">Mission Status</h2>
          <div className="space-y-3">
             <p>Status: <span className='font-bold'>{missionStatus}</span></p>
             <p>Altitude: {simulation.altitude.toFixed(2)} km</p>
             <p>Speed: {(simulation.speed * 3600).toFixed(0)} km/h</p>
             <p>Stage: {simulation.stage}</p>
             <div>
                <Label>Fuel: {simulation.fuel.toFixed(1)} units</Label>
                <Progress value={getFuelPercentage()} className="h-4 mt-1" indicatorClassName={getFuelPercentage() < 20 ? 'bg-destructive' : 'bg-primary'} />
             </div>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-xl font-bold">Systems Checklist</h2>
          <ul className="space-y-2">
              {checks.map((check, index) => (
                  <li key={index} className="flex justify-between items-center">
                      <span>{check.name}</span>
                      <span className={`px-2 py-1 text-xs rounded-full ${
                        check.status === 'Go' ? 'bg-green-800 text-green-100' : 
                        check.status === 'No Go' ? 'bg-red-800 text-red-100' :
                        check.status === 'Checking' ? 'bg-yellow-800 text-yellow-100' : 'bg-gray-700 text-gray-300'
                      }`}>{check.status}</span>
                  </li>
              ))}
          </ul>
        </div>
      </div>

      <Separator />

      <div className="space-y-4">
        <h2 className="text-xl font-bold">Event Log</h2>
        <div ref={eventsLogRef} className="h-96 overflow-y-auto bg-card p-3 rounded border text-sm">
            {events.map((event, index) => (
                <p key={index}>
                    <span className="text-muted-foreground">T+{String(event.time.toFixed(0)).padStart(5, '0')}s: </span>
                    <span className={event.type === 'SUCCESS' ? 'text-green-400' : event.type === 'FAILURE' ? 'text-red-400' : 'text-foreground'}>
                    {event.message}
                    </span>
                </p>
            ))}
        </div>
      </div>
    </div>
  );
}
