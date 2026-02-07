// DOM element references
const elements = {
    presetSelect: document.getElementById('presetSelect'),
    g: document.getElementById('g'),
    v_min: document.getElementById('v_min'),
    v_max: document.getElementById('v_max'),
    delta_v: document.getElementById('delta_v'),
    angle_min: document.getElementById('angle_min'),
    angle_max: document.getElementById('angle_max'),
    delta_angle: document.getElementById('delta_angle'),
    target_distance: document.getElementById('target_distance'),
    distance_deviation: document.getElementById('distance_deviation'),
    generateBtn: document.getElementById('generateBtn'),
    errorLine: document.getElementById('errorLine'),
    summaryLine: document.getElementById('summaryLine'),
    hitPairsSection: document.getElementById('hitPairsSection'),
    hitPairsOutput: document.getElementById('hitPairsOutput'),
    rangeTable: document.getElementById('rangeTable')
};

// Constants
const EPS = 1e-9; // Epsilon for inclusive float loops
const MAX_CELLS = 60000; // Maximum table size

// Presets configuration
const presets = {
    default: {
        g: 9.81,
        v_min: 10,
        v_max: 20,
        delta_v: 1,
        angle_min: 45,
        angle_max: 90,
        delta_angle: 1,
        target_distance: '',
        distance_deviation: 0.1
    },
    fineAngles: {
        g: 9.81,
        v_min: 5,
        v_max: 15,
        delta_v: 1,
        angle_min: 45,
        angle_max: 90,
        delta_angle: 0.5,
        target_distance: '',
        distance_deviation: 0.1
    },
    highVelocity: {
        g: 9.81,
        v_min: 20,
        v_max: 50,
        delta_v: 2,
        angle_min: 45,
        angle_max: 90,
        delta_angle: 5,
        target_distance: '',
        distance_deviation: 0.5
    }
};

// Debounce timer
let debounceTimer = null;

/**
 * Read all input values from the form
 */
function getInputValues() {
    return {
        g: parseFloat(elements.g.value),
        v_min: parseFloat(elements.v_min.value),
        v_max: parseFloat(elements.v_max.value),
        delta_v: parseFloat(elements.delta_v.value),
        angle_min: parseFloat(elements.angle_min.value),
        angle_max: parseFloat(elements.angle_max.value),
        delta_angle: parseFloat(elements.delta_angle.value),
        target_distance: elements.target_distance.value.trim() ? parseFloat(elements.target_distance.value) : null,
        distance_deviation: parseFloat(elements.distance_deviation.value)
    };
}

/**
 * Validate input values and return error message if invalid
 */
function validateInputs(inputs) {
    if (isNaN(inputs.g) || inputs.g <= 0) {
        return 'Error: Gravity (g) must be greater than 0.';
    }

    if (inputs.target_distance !== null && (isNaN(inputs.target_distance) || inputs.target_distance < 0)) {
        return 'Error: Target distance must be a non-negative number (or left blank).';
    }
    
    if (isNaN(inputs.delta_v) || inputs.delta_v <= 0) {
        return 'Error: Velocity step (Δv) must be greater than 0.';
    }
    
    if (isNaN(inputs.delta_angle) || inputs.delta_angle <= 0) {
        return 'Error: Angle step (Δangle) must be greater than 0.';
    }
    
    if (isNaN(inputs.v_min) || isNaN(inputs.v_max) || inputs.v_max < inputs.v_min) {
        return 'Error: Max velocity must be greater than or equal to min velocity.';
    }
    
    if (isNaN(inputs.angle_min) || isNaN(inputs.angle_max) || inputs.angle_max < inputs.angle_min) {
        return 'Error: Max angle must be greater than or equal to min angle.';
    }
    
    if (isNaN(inputs.distance_deviation) || inputs.distance_deviation < 0) {
        return 'Error: Distance deviation must be non-negative.';
    }
    
    // Check table size
    const vCount = Math.floor((inputs.v_max - inputs.v_min) / inputs.delta_v) + 1;
    const angleCount = Math.floor((inputs.angle_max - inputs.angle_min) / inputs.delta_angle) + 1;
    const totalCells = vCount * angleCount;
    
    if (totalCells > MAX_CELLS) {
        return `Error: Table too large (${totalCells.toLocaleString()} cells). Please use larger steps or smaller ranges.`;
    }
    
    return null;
}

/**
 * Generate array of values with inclusive float stepping
 */
function generateRange(min, max, delta) {
    const values = [];
    let current = min;
    
    while (current <= max + EPS) {
        values.push(current);
        current += delta;
    }
    
    return values;
}

/**
 * Convert degrees to radians
 */
function degreesToRadians(degrees) {
    return degrees * Math.PI / 180;
}

/**
 * Calculate projectile range
 */
function calculateRange(velocity, angleDegrees, gravity) {
    const angleRadians = degreesToRadians(angleDegrees);
    const distance = (2 * velocity * velocity * Math.sin(angleRadians) * Math.cos(angleRadians)) / gravity;
    return distance;
}

/**
 * Check if a distance is a hit
 */
function isHit(distance, target, deviation) {
    return Math.abs(distance - target) <= deviation;
}

/**
 * Generate the range table
 */
function generateTable() {
    // Clear previous errors
    elements.errorLine.textContent = '';
    elements.summaryLine.textContent = '';
    if (elements.hitPairsSection) elements.hitPairsSection.hidden = true;
    if (elements.hitPairsOutput) elements.hitPairsOutput.value = '';
    
    // Get and validate inputs
    const inputs = getInputValues();
    const error = validateInputs(inputs);
    
    if (error) {
        elements.errorLine.textContent = error;
        elements.rangeTable.innerHTML = '';
        return;
    }
    
    // Generate velocity and angle arrays
    const velocities = generateRange(inputs.v_min, inputs.v_max, inputs.delta_v);
    const angles = generateRange(inputs.angle_min, inputs.angle_max, inputs.delta_angle);
    
    // Start building table HTML
    let tableHTML = '<thead><tr>';
    
    // Corner cell
    tableHTML += '<th class="angleCol">Angle \\ Velocity</th>';
    
    // Header row - velocities
    for (const v of velocities) {
        tableHTML += `<th>v=${v.toFixed(1)}</th>`;
    }
    
    tableHTML += '</tr></thead><tbody>';
    
    // Track hits
    let hitCount = 0;
    const hasTarget = inputs.target_distance !== null;
    const hitPairs = [];
    
    // Generate rows - one per angle
    for (const angle of angles) {
        tableHTML += '<tr>';
        
        // First column - angle
        tableHTML += `<th class="angleCol">${angle.toFixed(1)}°</th>`;
        
        // Data cells - distances
        for (const v of velocities) {
            const distance = calculateRange(v, angle, inputs.g);
            const distanceStr = distance.toFixed(2);
            
            // Check for hit
            let cellClass = '';
            if (hasTarget && isHit(distance, inputs.target_distance, inputs.distance_deviation)) {
                cellClass = ' class="hitCell"';
                hitCount++;
                hitPairs.push({ v, angle, distance });
            }
            
            tableHTML += `<td${cellClass}>${distanceStr}</td>`;
        }
        
        tableHTML += '</tr>';
    }
    
    tableHTML += '</tbody>';
    
    // Update table
    elements.rangeTable.innerHTML = tableHTML;
    
    // Update summary if target is set
    if (hasTarget) {
        elements.summaryLine.textContent = `Hits: ${hitCount} (target ${inputs.target_distance}m ± ${inputs.distance_deviation}m)`;

        if (elements.hitPairsSection && elements.hitPairsOutput) {
            const lines = hitPairs.map(h =>
                `v=${h.v.toFixed(2)} m/s, angle=${h.angle.toFixed(2)}°, range=${h.distance.toFixed(2)} m`
            );
            elements.hitPairsOutput.value = lines.length ? lines.join('\n') : 'No hits.';
            elements.hitPairsSection.hidden = false;
        }
    }
}

/**
 * Debounced generate function
 */
function debouncedGenerate() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
        generateTable();
    }, 200);
}

/**
 * Apply a preset
 */
function applyPreset(presetName) {
    const preset = presets[presetName];
    if (!preset) return;
    
    elements.g.value = preset.g;
    elements.v_min.value = preset.v_min;
    elements.v_max.value = preset.v_max;
    elements.delta_v.value = preset.delta_v;
    elements.angle_min.value = preset.angle_min;
    elements.angle_max.value = preset.angle_max;
    elements.delta_angle.value = preset.delta_angle;
    elements.target_distance.value = preset.target_distance;
    elements.distance_deviation.value = preset.distance_deviation;
    
    // Regenerate table
    generateTable();
}

/**
 * Initialize event listeners
 */
function initializeEventListeners() {
    // Generate button
    elements.generateBtn.addEventListener('click', generateTable);
    
    // Preset selector
    elements.presetSelect.addEventListener('change', (e) => {
        if (e.target.value) {
            applyPreset(e.target.value);
        }
    });
    
    // All input fields - debounced regeneration
    const inputElements = [
        elements.g,
        elements.v_min,
        elements.v_max,
        elements.delta_v,
        elements.angle_min,
        elements.angle_max,
        elements.delta_angle,
        elements.target_distance,
        elements.distance_deviation
    ];
    
    inputElements.forEach(input => {
        input.addEventListener('input', debouncedGenerate);
    });
}

/**
 * Initialize the app
 */
function initialize() {
    initializeEventListeners();
    // Generate initial table with default values
    generateTable();
}

// Start the app when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
} else {
    initialize();
}
