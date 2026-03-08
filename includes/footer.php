</div> 
    <script>
    const ctx = document.getElementById('lifespanChart').getContext('2d');
    new Chart(ctx, {
        type: 'bar',
        data: {
            // PHP echo will output the arrays we built above
            labels: <?php echo json_encode($labels); ?>,
            datasets: [
                { 
                    label: 'New', 
                    data: <?php echo json_encode($newData); ?>, 
                    backgroundColor: '#1e3c72' 
                },
                { 
                    label: 'Good', 
                    data: <?php echo json_encode($goodData); ?>, 
                    backgroundColor: '#2ecc71' 
                },
                { 
                    label: 'Aging', 
                    data: <?php echo json_encode($agingData); ?>, 
                    backgroundColor: '#f39c12' 
                },
                { 
                    label: 'Needs Replacement', 
                    data: <?php echo json_encode($replacementData); ?>, 
                    backgroundColor: '#e74c3c' 
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false, // Important: allows chart to fill the CSS height
            scales: {
                y: { 
                    beginAtZero: true,
                    max: 150 // Optional: Set a max to match your target design
                }
            },
            plugins: {
                legend: { position: 'bottom' }
            }
        }
    });
</script>
</body>
</html>