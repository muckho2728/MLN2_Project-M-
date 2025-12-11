import { useState, useEffect } from 'react';
import { IndicatorBar } from './IndicatorBar';
import { PolicyCard } from './PolicyCard';
import { GameLog, LogEntry } from './GameLog';
import { SpecialEventModal } from './SpecialEventModal';
import { Policy, getRandomPolicies } from '../data/policies';
import { getRandomSpecialEvent, resetEventTracking, SpecialEvent } from '../data/special-events';
import { GameResult } from '../App';

interface GameScreenProps {
  onGameEnd: (result: GameResult) => void;
}

export function GameScreen({ onGameEnd }: GameScreenProps) {
  // Core game state
  const [round, setRound] = useState(1);
  const [C, setC] = useState(50); // Capital
  const [L, setL] = useState(50); // Labor
  const [R, setR] = useState(50); // Reproduction
  
  // Tracking for calculations
  const [totalLaborTime, setTotalLaborTime] = useState(0);
  const [totalSurplusLabor, setTotalSurplusLabor] = useState(0);
  const [lowRCount, setLowRCount] = useState(0); // Count consecutive rounds with R < 15
  
  // UI state
  const [currentPolicies, setCurrentPolicies] = useState<Policy[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [specialEvent, setSpecialEvent] = useState<SpecialEvent | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Initialize first round
  useEffect(() => {
    setCurrentPolicies(getRandomPolicies(3));
    resetEventTracking();
    addLog(1, 'Bắt đầu chu kỳ sản xuất tư bản chủ nghĩa...', 'policy');
  }, []);

  // Check lose conditions
  useEffect(() => {
    if (round > 1) {
      checkLoseConditions();
    }
  }, [C, L, R, round, lowRCount]);

  // Check win condition
  useEffect(() => {
    if (round > 30 && C > 0 && L > 0 && R > 0) {
      endGame(true, 'Hoàn thành 30 vòng - bạn đã cân bằng được mâu thuẫn tư bản và lao động!');
    }
  }, [round]);

  const checkLoseConditions = () => {
    // Condition 1: Any indicator reaches 0
    if (C <= 0 || L <= 0 || R <= 0) {
      let reason = '';
      if (C <= 0) {
        reason = 'Tư bản cạn kiệt - hệ thống sản xuất sụp đổ!';
      } else if (L <= 0) {
        reason = 'Lực lượng lao động kiệt quệ - không còn ai để bóc lột!';
      } else {
        reason = 'Tái sản xuất sức lao động về 0 - công nhân không thể tiếp tục làm việc!';
      }
      setTimeout(() => endGame(false, reason), 500);
      return;
    }

    // Condition 2: |C - L| > 40 (contradiction too large)
    const contradiction = Math.abs(C - L);
    if (contradiction > 50) {
      const reason = `Mâu thuẫn giữa Tư bản và Lao động quá lớn (|C-L| = ${contradiction.toFixed(0)} > 40). Hệ thống không thể duy trì!`;
      addLog(round, reason, 'critical');
      setTimeout(() => endGame(false, reason), 500);
      return;
    }

    // Condition 3: R < 15 for 3 consecutive rounds
    if (R < 15) {
      const newCount = lowRCount + 1;
      setLowRCount(newCount);
      
      if (newCount >= 3) {
        const reason = 'Tái sản xuất sức lao động < 15 trong 3 vòng liên tiếp. Công nhân kiệt quệ hoàn toàn!';
        addLog(round, reason, 'critical');
        setTimeout(() => endGame(false, reason), 500);
        return;
      } else {
        addLog(round, `Cảnh báo: R < 15 (${newCount}/3 vòng liên tiếp)`, 'warning');
      }
    } else {
      setLowRCount(0); // Reset counter
    }

    // Warning for high contradiction
    if (contradiction > 30) {
      addLog(round, `Mâu thuẫn tăng cao: |C-L| = ${contradiction.toFixed(0)}`, 'warning');
    }
  };

  const calculateMarxianMetrics = () => {
    // Based on Marx's formulas:
    // Labor-time = total labor hours worked
    // Necessary labor = labor needed to reproduce labor power (related to R)
    // Surplus labor = labor-time - necessary labor
    // Surplus value (M') = value created by surplus labor
    // Rate of exploitation = M'/Ln = surplus labor / necessary labor
    
    const laborTime = totalLaborTime;
    const necessaryLabor = laborTime * (R / 100); // R represents wage/welfare level
    const surplusLabor = totalSurplusLabor;
    const surplusValue = surplusLabor * (C / 50); // Capital intensity affects value
    const exploitationRate = necessaryLabor > 0 ? surplusLabor / necessaryLabor : 0;

    return {
      laborTime,
      necessaryLabor,
      surplusLabor,
      surplusValue,
      exploitationRate
    };
  };

  const endGame = (survived: boolean, reason: string) => {
    const metrics = calculateMarxianMetrics();
    
    const result: GameResult = {
      survived,
      rounds: round - 1,
      finalC: Math.max(0, C),
      finalL: Math.max(0, L),
      finalR: Math.max(0, R),
      laborTime: metrics.laborTime,
      necessaryLabor: metrics.necessaryLabor,
      surplusLabor: metrics.surplusLabor,
      surplusValue: metrics.surplusValue,
      exploitationRate: metrics.exploitationRate,
      reason
    };

    onGameEnd(result);
  };

  const handlePolicySelect = (policy: Policy) => {
    if (isProcessing) return;
    
    setIsProcessing(true);

    // Apply policy effects
    const newC = Math.max(0, Math.min(100, C + policy.effects.C));
    const newL = Math.max(0, Math.min(100, L + policy.effects.L));
    const newR = Math.max(0, Math.min(100, R + policy.effects.R));

    setC(newC);
    setL(newL);
    setR(newR);

    // Track labor metrics
    setTotalLaborTime(prev => prev + newL);
    const surplusThisRound = Math.max(0, newL - (newR * 0.5)); // Simplified surplus calculation
    setTotalSurplusLabor(prev => prev + surplusThisRound);

    // Log action
    addLog(round, `Chính sách: ${policy.name}`, 'policy');

    // Check for special event
    setTimeout(() => {
      const event = getRandomSpecialEvent(round);
      if (event) {
        setSpecialEvent(event);
      } else {
        advanceRound();
      }
    }, 800);
  };

  const handleEventClose = () => {
    if (!specialEvent) return;

    // Apply event effects
    const newC = Math.max(0, Math.min(100, C + specialEvent.effects.C));
    const newL = Math.max(0, Math.min(100, L + specialEvent.effects.L));
    const newR = Math.max(0, Math.min(100, R + specialEvent.effects.R));

    setC(newC);
    setL(newL);
    setR(newR);

    addLog(round, `Sự kiện: ${specialEvent.title}`, 'event');
    
    setSpecialEvent(null);
    advanceRound();
  };

  const advanceRound = () => {
    setTimeout(() => {
      setRound(round + 1);
      setCurrentPolicies(getRandomPolicies(3));
      setIsProcessing(false);
    }, 500);
  };

  const addLog = (round: number, message: string, type: LogEntry['type']) => {
    setLogs(prev => [...prev, { round, message, type }]);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-red-50 via-orange-50 to-rose-50 p-4 md:p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-6">
          <h1 className="text-red-700 mb-3">Mật Mã Thặng Dư</h1>
          <div className="inline-block bg-white border-2 border-red-400 rounded-full px-6 py-2 shadow-lg">
            <span className="text-gray-700">Vòng </span>
            <span className="text-red-700 text-xl">{round}</span>
            <span className="text-gray-700"> / 30</span>
          </div>
        </div>

        {/* Main Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Indicators */}
          <div className="lg:col-span-3 space-y-4">
            <IndicatorBar
              label="Capital (C)"
              value={C}
              maxValue={100}
              icon="🏦"
              color="blue"
              warning={C < 15}
            /> 
            
            <IndicatorBar
              label="Labor (L)"
              value={L}
              maxValue={100}
              icon="👷"
              color="green"
              warning={L < 15}
            />
            
            <IndicatorBar
              label="Reproduction (R)"
              value={R}
              maxValue={100}
              icon="🏥"
              color="orange"
              warning={R < 15}
            />

            {/* Contradiction Indicator */}
            <div className="bg-purple-50 border-2 border-purple-300 rounded-2xl p-4">
              <div className="text-purple-700 mb-2">Mâu thuẫn |C-L|</div>
              <div className={`text-3xl ${Math.abs(C - L) > 30 ? 'text-red-600' : 'text-purple-700'}`}>
                {Math.abs(C - L).toFixed(0)}
              </div>
              <div className="text-xs text-gray-500 mt-1">Giới hạn: 40</div>
              {Math.abs(C - L) > 30 && (
                <div className="text-red-600 text-sm mt-2 animate-pulse">
                  ⚠️ Nguy hiểm!
                </div>
              )}
            </div>

            {/* Low R Counter */}
            {lowRCount > 0 && (
              <div className="bg-red-50 border-2 border-red-300 rounded-2xl p-4 animate-pulse">
                <div className="text-red-700 mb-2">Cảnh báo R thấp</div>
                <div className="text-2xl text-red-600">{lowRCount}/3 vòng</div>
                <div className="text-xs text-gray-600 mt-1">R {'<'} 15 liên tiếp</div>
              </div>
            )}
          </div>

          {/* Center: Policy Cards */}
          <div className="lg:col-span-6">
            <div className="bg-white/60 backdrop-blur-sm border-2 border-gray-200 rounded-2xl p-6 mb-6">
              <h2 className="text-gray-700 mb-6 text-center text-lg">
                Chọn chính sách sản xuất:
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {currentPolicies.map((policy) => (
                  <PolicyCard
                    key={policy.id}
                    policy={policy}
                    onSelect={() => handlePolicySelect(policy)}
                    disabled={isProcessing}
                  />
                ))}
              </div>
              
              {isProcessing && (
                <div className="mt-6 text-center">
                  <div className="inline-block animate-spin text-5xl">⚙️</div>
                  <div className="text-gray-600 mt-2">Đang xử lý...</div>
                </div>
              )}
            </div>

            {/* Theory Box */}
            <div className="bg-gradient-to-br from-red-50 to-orange-50 border-2 border-red-200 rounded-2xl p-6">
              <h3 className="text-red-700 mb-3 flex items-center gap-2">
                <span className="text-xl">📖</span>
                Lý thuyết Marx
              </h3>
              <p className="text-gray-700 text-sm leading-relaxed mb-3">
                <strong className="text-red-600">Giá trị thặng dư (M')</strong> là phần giá trị do công nhân tạo ra 
                nhưng không được trả công. Nó bằng <strong>Surplus Labor</strong> (lao động thặng dư) - phần lao động vượt quá 
                mức cần thiết để tái sản xuất sức lao động.
              </p>
              <p className="text-gray-700 text-sm leading-relaxed">
                <strong className="text-red-600">Tỷ lệ bóc lột (M'/Ln)</strong> = Surplus Labor / Necessary Labor. 
                Đây là chỉ số cốt lõi đo mức độ bóc lột của chế độ tư bản.
              </p>
            </div>
          </div>

          {/* Right: Event Log */}
          <div className="lg:col-span-3">
            <GameLog logs={logs} currentRound={round} />
          </div>
        </div>
      </div>

      {/* Special Event Modal */}
      {specialEvent && (
        <SpecialEventModal
          event={specialEvent}
          onClose={handleEventClose}
        />
      )}
    </div>
  );
}
