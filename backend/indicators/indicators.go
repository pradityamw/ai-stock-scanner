package indicators

import (
	"math"
)

// EMA calculates Exponential Moving Average
func EMA(values []float64, period int) []float64 {
	if len(values) < period {
		return nil
	}

	result := make([]float64, len(values))
	multiplier := 2.0 / (float64(period) + 1.0)

	// Calculate initial SMA for first element
	var sum float64
	for i := 0; i < period; i++ {
		sum += values[i]
	}
	sma := sum / float64(period)
	result[period-1] = sma

	// Calculate remaining EMAs
	for i := period; i < len(values); i++ {
		result[i] = (values[i]-result[i-1])*multiplier + result[i-1]
	}

	// Slice off the uncalculated leading elements
	return result[period-1:]
}

// SMA calculates Simple Moving Average
func SMA(values []float64, period int) []float64 {
	if len(values) < period {
		return nil
	}

	result := make([]float64, len(values)-period+1)
	var sum float64
	for i := 0; i < period; i++ {
		sum += values[i]
	}
	result[0] = sum / float64(period)

	for i := period; i < len(values); i++ {
		sum = sum - values[i-period] + values[i]
		result[i-period+1] = sum / float64(period)
	}

	return result
}

// RSI calculates Relative Strength Index
func RSI(values []float64, period int) []float64 {
	if len(values) <= period {
		return nil
	}

	result := make([]float64, len(values))

	var avgGain, avgLoss float64
	for i := 1; i <= period; i++ {
		diff := values[i] - values[i-1]
		if diff > 0 {
			avgGain += diff
		} else {
			avgLoss -= diff
		}
	}
	avgGain /= float64(period)
	avgLoss /= float64(period)

	if avgLoss == 0 {
		result[period] = 100
	} else {
		rs := avgGain / avgLoss
		result[period] = 100 - (100 / (1 + rs))
	}

	for i := period + 1; i < len(values); i++ {
		diff := values[i] - values[i-1]
		var gain, loss float64
		if diff > 0 {
			gain = diff
		} else {
			loss = -diff
		}

		avgGain = (avgGain*float64(period-1) + gain) / float64(period)
		avgLoss = (avgLoss*float64(period-1) + loss) / float64(period)

		if avgLoss == 0 {
			result[i] = 100
		} else {
			rs := avgGain / avgLoss
			result[i] = 100 - (100 / (1 + rs))
		}
	}

	return result[period:]
}

type MACDResult struct {
	MACD      []float64
	Signal    []float64
	Histogram []float64
}

// MACD calculates Moving Average Convergence Divergence
func MACD(values []float64, fastPeriod, slowPeriod, signalPeriod int) *MACDResult {
	emaFast := EMA(values, fastPeriod)
	emaSlow := EMA(values, slowPeriod)

	if len(emaFast) == 0 || len(emaSlow) == 0 {
		return nil
	}

	// Align Fast and Slow EMAs (slow starts later)
	fastOffset := len(values) - len(emaFast)
	slowOffset := len(values) - len(emaSlow)
	alignOffset := slowOffset - fastOffset

	macdLength := len(emaSlow)
	macdLine := make([]float64, macdLength)
	for i := 0; i < macdLength; i++ {
		macdLine[i] = emaFast[i+alignOffset] - emaSlow[i]
	}

	signalLine := EMA(macdLine, signalPeriod)
	if len(signalLine) == 0 {
		return nil
	}

	signalOffset := len(macdLine) - len(signalLine)
	finalLength := len(signalLine)

	result := &MACDResult{
		MACD:      macdLine[signalOffset:],
		Signal:    signalLine,
		Histogram: make([]float64, finalLength),
	}

	for i := 0; i < finalLength; i++ {
		result.Histogram[i] = result.MACD[i] - result.Signal[i]
	}

	return result
}

// ATR calculates Average True Range
func ATR(highs, lows, closes []float64, period int) []float64 {
	n := len(closes)
	if n < period+1 || len(highs) != n || len(lows) != n {
		return nil
	}

	tr := make([]float64, n-1)
	for i := 1; i < n; i++ {
		hl := highs[i] - lows[i]
		hc := math.Abs(highs[i] - closes[i-1])
		lc := math.Abs(lows[i] - closes[i-1])
		tr[i-1] = math.Max(hl, math.Max(hc, lc))
	}

	// Wilder's MA of TR
	atr := make([]float64, len(tr))
	var trSum float64
	for i := 0; i < period; i++ {
		trSum += tr[i]
	}
	atr[period-1] = trSum / float64(period)

	for i := period; i < len(tr); i++ {
		atr[i] = (atr[i-1]*float64(period-1) + tr[i]) / float64(period)
	}

	return atr[period-1:]
}

// ADX calculates Average Directional Index
func ADX(highs, lows, closes []float64, period int) []float64 {
	n := len(closes)
	if n < 2*period || len(highs) != n || len(lows) != n {
		return nil
	}

	tr := make([]float64, n-1)
	plusDM := make([]float64, n-1)
	minusDM := make([]float64, n-1)

	for i := 1; i < n; i++ {
		hl := highs[i] - lows[i]
		hc := math.Abs(highs[i] - closes[i-1])
		lc := math.Abs(lows[i] - closes[i-1])
		tr[i-1] = math.Max(hl, math.Max(hc, lc))

		up := highs[i] - highs[i-1]
		down := lows[i-1] - lows[i]

		if up > down && up > 0 {
			plusDM[i-1] = up
		} else {
			plusDM[i-1] = 0
		}

		if down > up && down > 0 {
			minusDM[i-1] = down
		} else {
			minusDM[i-1] = 0
		}
	}

	// Smooth TR, +DM, -DM
	smoothTR := make([]float64, len(tr))
	smoothPlusDM := make([]float64, len(plusDM))
	smoothMinusDM := make([]float64, len(minusDM))

	var trSum, pDMSum, mDMSum float64
	for i := 0; i < period; i++ {
		trSum += tr[i]
		pDMSum += plusDM[i]
		mDMSum += minusDM[i]
	}
	smoothTR[period-1] = trSum
	smoothPlusDM[period-1] = pDMSum
	smoothMinusDM[period-1] = mDMSum

	for i := period; i < len(tr); i++ {
		smoothTR[i] = smoothTR[i-1] - (smoothTR[i-1] / float64(period)) + tr[i]
		smoothPlusDM[i] = smoothPlusDM[i-1] - (smoothPlusDM[i-1] / float64(period)) + plusDM[i]
		smoothMinusDM[i] = smoothMinusDM[i-1] - (smoothMinusDM[i-1] / float64(period)) + minusDM[i]
	}

	dx := make([]float64, len(tr))
	for i := period - 1; i < len(tr); i++ {
		if smoothTR[i] == 0 {
			dx[i] = 0
			continue
		}
		plusDI := 100.0 * (smoothPlusDM[i] / smoothTR[i])
		minusDI := 100.0 * (smoothMinusDM[i] / smoothTR[i])
		sum := plusDI + minusDI
		if sum == 0 {
			dx[i] = 0
		} else {
			dx[i] = 100.0 * math.Abs(plusDI-minusDI) / sum
		}
	}

	// ADX is the EMA (or smoothed average) of DX
	// Start calculating ADX after we have 'period' DX values (i.e. at 2*period - 1 in terms of daily data)
	adxStartIdx := 2*period - 2
	if len(dx) <= adxStartIdx {
		return nil
	}

	adx := make([]float64, len(dx))
	var dxSum float64
	for i := period - 1; i < adxStartIdx; i++ {
		dxSum += dx[i]
	}
	adx[adxStartIdx] = dxSum / float64(period)

	for i := adxStartIdx + 1; i < len(dx); i++ {
		adx[i] = (adx[i-1]*float64(period-1) + dx[i]) / float64(period)
	}

	// Slice off uncalculated elements
	return adx[adxStartIdx:]
}

type BBResult struct {
	Upper  []float64
	Middle []float64
	Lower  []float64
}

// BollingerBands calculates Upper, Middle and Lower Bollinger Bands
func BollingerBands(values []float64, period int, stdDevMult float64) *BBResult {
	if len(values) < period {
		return nil
	}

	middle := SMA(values, period)
	upper := make([]float64, len(middle))
	lower := make([]float64, len(middle))

	for i := 0; i < len(middle); i++ {
		// Calculate standard deviation of window
		startIdx := i
		var sumSquares float64
		mean := middle[i]
		for j := 0; j < period; j++ {
			diff := values[startIdx+j] - mean
			sumSquares += diff * diff
		}
		stdDev := math.Sqrt(sumSquares / float64(period))
		upper[i] = mean + stdDevMult*stdDev
		lower[i] = mean - stdDevMult*stdDev
	}

	return &BBResult{
		Upper:  upper,
		Middle: middle,
		Lower:  lower,
	}
}
