def bit_not(n, numbits=400):
    return (1 << numbits) - 1 - n

n = int(input()) + 1

field = [input() for _ in range(n)]

# Вводим границы
k = int(input())

cache = []
total = 0
for i in range(k):
    m = int(input())
    dots = []
    dots2 = set()
    dotsm = 0
    mask = 0
    for j in range(m):
        y, x = map(int, input().split())
        dots.append((x, y))
        dots2.add((x, y))
        dotsm = dotsm | (1 << (x * n + y))
    dots = dots + dots
    #print(dots)
    p = [[0 for _ in range(n)] for _ in range(n)]
    # Очень умный расчет внутренней площади многоугольника.
    # Основан на алгоритме с лучом, + ДП
    for x in range(n):
        if dots2.__contains__((x, 0)):
            a = dots.index((x, 0))
            xl = dots[a-1][0] - x
            xr = dots[a+1][0] - x

            if xl * xr == 0: # рядом с вертикалью
                if xl + xr == 1:
                    p[x][0] = 1
                else:
                    pass
            elif xl * xr == -1: # меняется
                p[x][0] = 1
            else: # не меняется
                pass
        # Здесь мог бы быть перебор всех точек, но мы используем уже рассчитанные лучи
        # O(kn^2) вместо O(kn^3)
        for y in range(1, n):
            if dots2.__contains__((x, y)):
                a = dots.index((x, y))
                xl = dots[a-1][0] - x
                xr = dots[a+1][0] - x

                if xl * xr == 0: # рядом с вертикалью
                    #print('!', dots[a-1], dots[a], dots[a+1])
                    if xl + xr == 1:
                        p[x][y] = p[x][y-1] + 1
                    else:
                        p[x][y] = p[x][y-1]
                elif xl * xr == -1: # меняется
                    p[x][y] = p[x][y-1] + 1
                else: # не меняется
                    p[x][y] = p[x][y-1]
                
            else:
                p[x][y] = p[x][y-1]
            if p[x][y] % 2 == 1:
                mask = mask | (1 << (x * n + y))
    for j in dots:
        mask = mask & bit_not(dotsm)
    #print(p, bin(dotsm), bin(mask))
    cache.append((dotsm, mask))
    total = total | mask

# Проверка последней границы

m = int(input())

y0, x0 = map(int, input().split())
x00, y00 = x0, y0

color = field[x0][y0]
#print(color)
dots = [(x0, y0)]
dotsm = 1 << (x0 * n + y0)

for i in range(m-1):
    y, x = map(int, input().split())
    dotsm = dotsm | 1 << (x * n + y)
    # Шаг только на единицу, Not neighbors
    if abs(x - x0) > 1 or abs(y-y0) > 1:
        print("Not neighbors")
        exit()
    #print(field[x][y])
    if field[x][y] != color:
        # Не пустая, No point
        if field[x][y] == '.':
            print("No point")
            exit()
        # Не другого цвета, Different colors
        else:
            print("Different colors")
            exit()
    
    # Не пересекается с собой, Self-intersection
    if (x, y) in dots:
        print("Self-intersection")
        exit()
    if (x != x0 and y != y0):
        if (x, y0) in dots and (x0, y) in dots:
            print("Self-intersection")
            exit()
    # Не пересекается с другими, Inside
    if total & (1 << (x*n + y)):
        print("Inside")
        exit()

    dots.append((x, y))
    x0, y0 = x, y
else:
    # Последняя точка 
    y, x = y00, x00
    # Шаг только на единицу, Not neighbors
    if abs(x - x0) > 1 or abs(y-y0) > 1:
        print("Not neighbors")
        exit()
    #print(field[x][y])
    if field[x][y] != color:
        # Не пустая, No point
        if field[x][y] == '.':
            print("No point")
            exit()
        # Не другого цвета, Different colors
        else:
            print("Different colors")
            exit()

    # Не пересекается с собой, Self-intersection, НЕ НАДО ДЛЯ НАЧАЛЬНОЙ ТОЧКИ
    if (x != x0 and y != y0):
        if (x, y0) in dots and (x0, y) in dots:
            print("Self-intersection")
            exit()
    # Не пересекается с другими, Inside
    if total & (1 << (x*n + y)):
        print("Inside")
        exit()

for i in cache:
    if dotsm == i[0]:
        print("Duplicate")
        exit()
    if dotsm & (i[0] | i[1]) == dotsm:
        print("Inside")
        exit()

print("OK")

dots = dots + dots
mask = 0
p = [[0 for _ in range(n)] for _ in range(n)]
for x in range(n):
    if dots.__contains__((x, 0)):
        a = dots.index((x, 0))
        xl = dots[a-1][0] - x
        xr = dots[a+1][0] - x

        if xl * xr == 0: # рядом с вертикалью
            if xl + xr == 1:
                p[x][0] = 1
            else:
                pass
        elif xl * xr == -1: # меняется
            p[x][0] = 1
        else: # не меняется
            pass

    for y in range(1, n):
        if dots.__contains__((x, y)):
            a = dots.index((x, y))
            xl = dots[a-1][0] - x
            xr = dots[a+1][0] - x

            if xl * xr == 0: # рядом с вертикалью
                #print('!', dots[a-1], dots[a], dots[a+1])
                if xl + xr == 1:
                    p[x][y] = p[x][y-1] + 1
                else:
                    p[x][y] = p[x][y-1]
            elif xl * xr == -1: # меняется
                p[x][y] = p[x][y-1] + 1
            else: # не меняется
                p[x][y] = p[x][y-1]
            
        else:
            p[x][y] = p[x][y-1]
        if p[x][y] % 2 == 1:
            mask = mask | (1 << (x * n + y))
for j in dots:
    mask = mask & bit_not(dotsm)
#print(p, bin(dotsm), bin(mask))

for k, v in enumerate(cache):
    if (v[0] | v[1]) & (dotsm | mask) == (v[0] | v[1]):
        print(k + 1, end=" ")